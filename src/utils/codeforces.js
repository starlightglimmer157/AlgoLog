import { formatTimestampDate, getCodeforcesProblemKey } from './analytics.js';

const EXTENSION_ID = import.meta.env.VITE_ALGOLOG_EXT_ID || 'hmmbkhmeglpefdnpkohplakjgonpdagc';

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

function normalizeTimestampSec(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

/**
 * Split a Codeforces problem URL into its contest / gym / group identity.
 * Used for the authenticated submission-history rows returned by the extension,
 * which expose links instead of the API's structured `problem` object.
 */
export function parseCodeforcesProblemUrl(rawUrl) {
  const text = String(rawUrl || '').trim();
  if (!text) return null;

  let match = text.match(/\/group\/([^/?#]+)\/contest\/(\d+)\/problem\/([a-zA-Z0-9]+)/i);
  if (match) {
    return { groupId: match[1], contestId: Number(match[2]), index: match[3].toUpperCase() };
  }

  match = text.match(/\/(?:contest|gym)\/(\d+)\/problem\/([a-zA-Z0-9]+)/i);
  if (match) {
    return { groupId: '', contestId: Number(match[1]), index: match[2].toUpperCase() };
  }

  match = text.match(/\/problemset\/problem\/(\d+)\/([a-zA-Z0-9]+)/i);
  if (match) {
    return { groupId: '', contestId: Number(match[1]), index: match[2].toUpperCase() };
  }

  match = text.match(/\/problemsets\/acmsguru\/problem\/\d+\/([a-zA-Z0-9]+)/i);
  if (match) {
    return { groupId: '', contestId: 99999, index: match[1].toUpperCase(), problemsetName: 'acmsguru' };
  }

  return null;
}

/**
 * Ask the AlgoLog browser extension to read the signed-in user's complete
 * Codeforces submission history (including joined groups & EDU courses).
 * Resolves `null` quickly when the extension is not installed or unreachable.
 */
export function requestCodeforcesSubmissionHistory(rawHandle) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null);
      return;
    }
    const runtime = window.chrome?.runtime;
    if (!runtime?.sendMessage || !EXTENSION_ID || EXTENSION_ID === 'YOUR_COPIED_EXTENSION_ID') {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 180000);

    try {
      runtime.sendMessage(
        EXTENSION_ID,
        { type: 'SYNC_ALL_CODEFORCES', handle: String(rawHandle || '').trim().replace(/^@+/, '') },
        (response) => {
          if (runtime.lastError || !response?.ok) {
            finish(null);
            return;
          }
          finish(response);
        }
      );
    } catch {
      finish(null);
    }
  });
}

/**
 * Fetch public profile metadata + rating history + every accepted problem for
 * one Codeforces handle, merging authenticated group/EDU history from the
 * AlgoLog browser extension.
 */
export async function fetchCodeforcesUserData(rawHandle, { signal, includeExtension = true } = {}) {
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
      const dedupKey =
        getCodeforcesProblemKey({
          contestId,
          index: idx,
          problemsetName,
          sourceId: `${keyPrefix || 'problem'}-${idx}`,
        }) || `${keyPrefix || 'problem'}-${idx}`;

      const prev = grouped.get(dedupKey) || {
        key: dedupKey,
        contestId,
        groupId: '',
        problemsetName,
        index: idx,
        fallbackName,
        problem: q,
        url: '',
        extensionOnly: false,
        okTimes: [],
        totalSubmissions: 0,
        latestAcId: null,
        latestAcTime: -1,
        estimatedTime: false,
      };

      prev.totalSubmissions += 1;
      if (s.verdict === 'OK') {
        const ts = normalizeTimestampSec(s.creationTimeSeconds);
        if (ts > 0) prev.okTimes.push(ts);
        if (ts >= prev.latestAcTime) {
          prev.latestAcTime = ts;
          prev.latestAcId = s.id || prev.latestAcId;
        }
      }

      if (!prev.problem.rating && q.rating) prev.problem = q;
      if ((!prev.problem.tags || !prev.problem.tags.length) && Array.isArray(q.tags) && q.tags.length) {
        prev.problem = { ...prev.problem, tags: q.tags };
      }

      grouped.set(dedupKey, prev);
    }

    if (batch.length < pageSize) break;
    from += batch.length;
  }

  let extensionConnected = false;
  let authenticatedSolvedCount = 0;

  if (includeExtension) {
    const history = await requestCodeforcesSubmissionHistory(canonicalHandle);
    if (history) {
      extensionConnected = true;
      const acceptedSubmissions = Array.isArray(history.submissions) ? history.submissions : [];

      for (const submission of acceptedSubmissions) {
        const verdict = String(submission?.verdict || 'OK').trim();
        if (!/^(ok|accepted)$/i.test(verdict)) continue;

        const parsedUrl = parseCodeforcesProblemUrl(submission?.url || '');
        const idx = String(submission?.index || parsedUrl?.index || '').trim().toUpperCase();
        if (!idx) continue;

        const rawContestId = submission?.contestId ?? parsedUrl?.contestId;
        const numericContestId = Number(rawContestId);
        const hasContestId =
          rawContestId !== undefined &&
          rawContestId !== null &&
          rawContestId !== '' &&
          Number.isInteger(numericContestId) &&
          numericContestId > 0;

        const groupId = String(submission?.groupId || parsedUrl?.groupId || '').trim();
        const problemsetName = String(
          submission?.problemsetName || parsedUrl?.problemsetName || (groupId ? `group-${groupId}` : '')
        ).trim();
        const contestId = hasContestId ? numericContestId : null;
        const title = String(submission?.title || '')
          .replace(new RegExp(`^${idx.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[.\\-:]\\s*`, 'i'), '')
          .trim();
        const fallbackName = title.toLowerCase().replace(/\s+/g, ' ');
        const url = String(submission?.url || '').trim();

        const dedupKey =
          getCodeforcesProblemKey({
            contestId,
            index: idx,
            groupId,
            problemsetName,
            sourceId: url || `${groupId || problemsetName || 'problem'}-${idx}`,
          }) || `${groupId || problemsetName || 'problem'}-${idx}`;

        const mapKey = dedupKey;
        let prev = grouped.get(mapKey);

        if (!prev) {
          prev = {
            key: dedupKey,
            contestId,
            groupId,
            problemsetName,
            index: idx,
            fallbackName,
            problem: {
              name: title || `${contestId || groupId || ''}${idx}`,
              contestId: contestId ?? undefined,
              index: idx,
              rating: 0,
              tags: groupId ? ['Group / EDU'] : [],
              problemsetName: problemsetName || undefined,
            },
            url,
            extensionOnly: true,
            okTimes: [],
            totalSubmissions: 0,
            latestAcId: null,
            latestAcTime: -1,
            estimatedTime: false,
          };
          authenticatedSolvedCount += 1;
        }

        prev.totalSubmissions = Math.max(1, prev.totalSubmissions + 1);
        if (prev.extensionOnly && !title) {
          prev.problem = { ...prev.problem, name: `${contestId || groupId || ''}${idx}` };
        }
        if (!prev.url && url) prev.url = url;

        const ts = normalizeTimestampSec(
          submission?.timestamp ?? submission?.creationTimeSeconds ?? submission?.solvedTimestamp
        );
        if (ts > 0) {
          prev.okTimes.push(ts);
        } else {
          prev.okTimes.push(Math.floor(Date.now() / 1000));
          prev.estimatedTime = true;
        }
        if (ts >= prev.latestAcTime) {
          prev.latestAcTime = ts;
          prev.latestAcId = submission?.submissionId || submission?.id || prev.latestAcId;
        } else if (!prev.latestAcId) {
          prev.latestAcId = submission?.submissionId || submission?.id || null;
        }

        prev.key = prev.key || dedupKey;
        grouped.set(mapKey, prev);
      }
    }
  }

  const problems = [];
  for (const [, g] of grouped.entries()) {
    if (g.okTimes.length === 0) continue;
    const minTs = Math.min(...g.okTimes);
    const solvedAt = formatTimestampDate(minTs);
    const q = g.problem;
    const isGym = Number.isInteger(g.contestId) && g.contestId >= 100000;
    const isAcmsguru = g.problemsetName === 'acmsguru';
    const identity = g.key || getCodeforcesProblemKey(g) || `${g.contestId || g.problemsetName || 'problem'}-${g.index}`;

    let url = g.url || '';
    if (!url) {
      if (isAcmsguru) {
        url = `https://codeforces.com/problemsets/acmsguru/problem/99999/${g.index}`;
      } else if (g.groupId && g.contestId) {
        url = `https://codeforces.com/group/${g.groupId}/contest/${g.contestId}/problem/${g.index}`;
      } else if (isGym) {
        url = `https://codeforces.com/gym/${g.contestId}/problem/${g.index}`;
      } else if (g.contestId) {
        url = `https://codeforces.com/contest/${g.contestId}/problem/${g.index}`;
      }
    }

    const nextReviewDate = minTs > 0 ? formatTimestampDate(minTs + 86400) : null;

    problems.push({
      id: `cf-${identity.replace(/[^a-zA-Z0-9_-]+/g, '_')}`,
      sourceId: identity,
      contestId: isAcmsguru ? 99999 : g.contestId || 0,
      index: g.index,
      groupId: g.groupId || '',
      problemsetName: g.problemsetName || '',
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
      solvedAtEstimated: Boolean(g.estimatedTime) || minTs <= 0,
      attempts: g.totalSubmissions,

      notes: '',
      url,
      reviewState: 'active',
      reviewStage: 0,
      nextReviewDate,
      reviewCount: 0,
      reviewDates: nextReviewDate ? [nextReviewDate] : [],
    });
  }

  return {
    handle: canonicalHandle,
    normalizedHandle: normalizedKey,
    profile,
    contests,
    problems,
    extensionConnected,
    authenticatedSolvedCount,
    publicSolvedCount: problems.length - authenticatedSolvedCount,
    excludedCounts: { gym: 0, ongoing: 0, privateContest: 0 },
  };
}