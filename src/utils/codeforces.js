import { formatTimestampDate } from './analytics.js';

/**
 * Normalize and validate a single Codeforces handle.
 * Disallows multi-handle commas/spaces to strictly prevent cross-user data mixing.
 */
export function normalizeCodeforcesHandle(raw) {
  const cleaned = String(raw || '').trim().replace(/^@+/, '');
  if (!cleaned) return '';
  if (/[\s,;]+/.test(cleaned)) {
    throw new Error('Enter a single Codeforces handle (multiple handles are disabled to prevent mixing accounts).');
  }
  if (!/^[a-zA-Z0-9_.-]{1,32}$/.test(cleaned)) {
    throw new Error('Codeforces handle contains invalid characters.');
  }
  return cleaned;
}

/**
 * Fetch public profile metadata + rating history + every accepted problem for
 * one Codeforces handle.
 *
 * The Codeforces profile "Solved" counter counts unique problems that have at
 * least one OK verdict, regardless of whether the problem belongs to a regular
 * contest, a gym, or a problemset. We mirror that exactly:
 *  - walk the entire user.status feed (paginated, never truncated),
 *  - keep all OK verdicts from contests, gyms, and problemset entries,
 *  - deduplicate by contestId + index, falling back to problemsetName + index
 *    and finally the normalized problem name when no contest id exists,
 *  - solve time is the earliest accepted submission for that unique problem.
 */
export async function fetchCodeforcesUserData(rawHandle, { signal } = {}) {
  const handle = normalizeCodeforcesHandle(rawHandle);
  if (!handle) {
    throw new Error('Enter your Codeforces handle first.');
  }

  const [infoRes, ratingRes] = await Promise.all([
    fetch(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`, { signal }),
    fetch(`https://codeforces.com/api/user.rating?handle=${encodeURIComponent(handle)}`, { signal }),
  ]);

  if (!infoRes.ok) {
    throw new Error(`Codeforces responded with HTTP ${infoRes.status}`);
  }
  const infoJson = await infoRes.json();
  if (infoJson.status !== 'OK' || !Array.isArray(infoJson.result) || !infoJson.result.length) {
    throw new Error(infoJson.comment || `Codeforces could not find handle "${handle}".`);
  }

  const userObj = infoJson.result[0];
  const canonicalHandle = userObj.handle || handle;
  const normalizedKey = canonicalHandle.toLowerCase();

  const profile = {
    handle: canonicalHandle,
    rating: Number(userObj.rating) || 0,
    maxRating: Number(userObj.maxRating) || 0,
    rank: userObj.rank || 'unrated',
    maxRank: userObj.maxRank || 'unrated',
    syncedAt: new Date().toISOString(),
  };

  // Contest participation history (kept strictly separate from solved problems)
  let contests = [];
  if (ratingRes.ok) {
    try {
      const ratingJson = await ratingRes.json();
      if (ratingJson.status === 'OK' && Array.isArray(ratingJson.result)) {
        contests = ratingJson.result
          .filter((rc) => {
            const cId = Number(rc.contestId);
            return Number.isInteger(cId) && cId > 0 && cId < 100000;
          })
          .map((rc) => {
            const ts = Number(rc.ratingUpdateTimeSeconds) || 0;
            const oldRating = Number(rc.oldRating) || 0;
            const newRating = Number(rc.newRating) || 0;
            return {
              id: `cf-contest-${rc.contestId}`,
              contestId: Number(rc.contestId),
              contestName: rc.contestName || `Contest #${rc.contestId}`,
              rank: Number(rc.rank) || 0,
              oldRating,
              newRating,
              ratingDelta: newRating - oldRating,
              timestamp: ts,
              date: ts ? formatTimestampDate(ts) : '',
              url: `https://codeforces.com/contest/${rc.contestId}`,
              syncedHandle: normalizedKey,
            };
          })
          .sort((a, b) => b.timestamp - a.timestamp);
      }
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }
  }

  // Walk every page of user.status. A unique submission id guard protects
  // against an API page overlap creating an inflated attempt count.
  const grouped = new Map();
  const seenSubmissionIds = new Set();
  let from = 1;
  const pageSize = 1000;

  while (true) {
    const statusRes = await fetch(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(canonicalHandle)}&from=${from}&count=${pageSize}`,
      { signal }
    );
    if (!statusRes.ok) {
      throw new Error(`Codeforces submissions API responded with HTTP ${statusRes.status}`);
    }
    const statusJson = await statusRes.json();
    if (statusJson.status !== 'OK') {
      throw new Error(statusJson.comment || `Could not load submissions for "${canonicalHandle}".`);
    }

    const batch = statusJson.result || [];
    for (const s of batch) {
      if (s?.id !== undefined && s?.id !== null) {
        const submissionId = String(s.id);
        if (seenSubmissionIds.has(submissionId)) continue;
        seenSubmissionIds.add(submissionId);
      }

      const q = s.problem;
      if (!q) continue;

      const idx = String(q.index || '').trim().toUpperCase();
      if (!idx) continue;

      const rawContestId = q.contestId ?? s.contestId;
      const numericContestId = Number(rawContestId);
      const hasContestId =
        rawContestId !== undefined &&
        rawContestId !== null &&
        rawContestId !== '' &&
        Number.isInteger(numericContestId) &&
        numericContestId > 0;
      const contestId = hasContestId ? numericContestId : null;
      const problemsetName = String(q.problemsetName || s.problemsetName || '').trim();
      const fallbackName = String(q.name || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');

      const keyPrefix = hasContestId ? String(contestId) : problemsetName || fallbackName;
      const dedupKey = `${keyPrefix || 'problem'}-${idx}`;

      const prev = grouped.get(dedupKey) || {
        contestId,
        problemsetName,
        index: idx,
        fallbackName,
        problem: q,
        okTimes: [],
        totalSubmissions: 0,
        latestAcId: null,
        latestAcTime: -1,
      };

      prev.totalSubmissions += 1;
      if (s.verdict === 'OK') {
        const ts = Number(s.creationTimeSeconds) || 0;
        if (ts > 0) prev.okTimes.push(ts);
        if (ts >= prev.latestAcTime) {
          prev.latestAcTime = ts;
          prev.latestAcId = s.id || prev.latestAcId;
        }
      }

      // Prefer richer problem metadata if any submission includes rating/tags.
      if (!prev.problem.rating && q.rating) prev.problem = q;
      if ((!prev.problem.tags || !prev.problem.tags.length) && Array.isArray(q.tags) && q.tags.length) {
        prev.problem = { ...prev.problem, tags: q.tags };
      }

      grouped.set(dedupKey, prev);
    }

    if (batch.length < pageSize) break;
    from += batch.length;
  }

  // Only include problems with at least one OK (Accepted) verdict.
  const problems = [];
  for (const [dedupKey, g] of grouped.entries()) {
    if (g.okTimes.length === 0) continue;
    const minTs = Math.min(...g.okTimes);
    const solvedAt = formatTimestampDate(minTs);
    const q = g.problem;
    const isGym = Number.isInteger(g.contestId) && g.contestId >= 100000;
    const isAcmsguru = g.problemsetName === 'acmsguru';

    let url = '';
    if (isAcmsguru) {
      url = `https://codeforces.com/problemsets/acmsguru/problem/99999/${g.index}`;
    } else if (isGym) {
      url = `https://codeforces.com/gym/${g.contestId}/problem/${g.index}`;
    } else if (g.contestId) {
      url = `https://codeforces.com/contest/${g.contestId}/problem/${g.index}`;
    }

    problems.push({
      id: `cf-${dedupKey.replace(/\//g, '_')}`,
      sourceId: dedupKey,
      contestId: isAcmsguru ? 99999 : g.contestId || 0,
      index: g.index,
      latestAcId: g.latestAcId || null,
      platform: 'Codeforces',
      syncedHandle: normalizedKey,
      title: q.name || g.fallbackName || `${g.contestId || g.problemsetName || ''}${g.index}`,
      number: isAcmsguru || !g.contestId ? g.index : `${g.contestId}${g.index}`,
      difficulty: q.rating ? String(q.rating) : 'Unrated',
      topics: Array.isArray(q.tags) ? q.tags : [],
      tags: Array.isArray(q.tags) ? q.tags : [],
      solvedAt,
      solvedTimestamp: minTs,
      attempts: g.totalSubmissions,
      notes: '',
      url,
      reviewState: 'backlog',
      reviewStage: 0,
      nextReviewDate: null,
      reviewCount: 0,
      reviewDates: [],
    });
  }

  return {
    handle: canonicalHandle,
    normalizedHandle: normalizedKey,
    profile,
    contests,
    problems,
    // Kept for compatibility with the dashboard. Nothing is filtered any more:
    // gyms, problemsets, and finished contests all contribute to the count.
    excludedCounts: { gym: 0, ongoing: 0, privateContest: 0 },
  };
}
