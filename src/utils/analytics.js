/**
 * Format a Date object as YYYY-MM-DD in the user's local timezone.
 */
export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Return local YYYY-MM-DD offset by `offsetDays` from today.
 */
export function getLocalDateStr(offsetDays = 0) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return formatLocalDate(d);
}

/**
 * Time-aware greeting based on client local hour.
 * 05:00-11:59 -> Good morning
 * 12:00-16:59 -> Good afternoon
 * 17:00-21:59 -> Good evening
 * 22:00-04:59 -> Late night session
 */
export function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Late night session';
}

/**
 * Validate external URL is http/https before rendering as a link.
 */
export function getSafeProblemUrl(problem) {
  if (!problem) return '';
  const raw = typeof problem.url === 'string' ? problem.url.trim() : '';
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (problem.platform === 'LeetCode' && problem.sourceId) {
    return `https://leetcode.com/problems/${problem.sourceId}/`;
  }
  if (problem.platform === 'Codeforces' && problem.contestId) {
    const cId = Number(problem.contestId);
    const idx = problem.index || (problem.sourceId ? String(problem.sourceId).split('-').slice(1).join('-') : '');
    const groupId = String(problem.groupId || '').trim();
    if (Number.isInteger(cId) && cId > 0 && idx) {
      if (groupId) return `https://codeforces.com/group/${groupId}/contest/${cId}/problem/${idx}`;
      if (cId === 99999) return `https://codeforces.com/problemsets/acmsguru/problem/99999/${idx}`;
      if (cId >= 100000) return `https://codeforces.com/gym/${cId}/problem/${idx}`;
      return `https://codeforces.com/contest/${cId}/problem/${idx}`;
    }
  }
  return '';
}

/**
 * Parse problem solve timestamp into unix seconds for reliable chronological sorting.
 * Handles seconds, milliseconds (> 1e12), and YYYY-MM-DD solvedAt fallbacks.
 */
export function parseTimestampSec(problem) {
  if (!problem) return 0;
  const rawTs = Number(problem.solvedTimestamp);
  if (Number.isFinite(rawTs) && rawTs > 0) {
    return rawTs > 1e12 ? Math.floor(rawTs / 1000) : rawTs;
  }
  if (typeof problem.solvedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(problem.solvedAt)) {
    const parsed = Date.parse(`${problem.solvedAt}T12:00:00`);
    if (Number.isFinite(parsed)) return Math.floor(parsed / 1000);
  }
  return 0;
}

/**
 * Format a Unix timestamp (seconds) as a deterministic UTC calendar date.
 * Using UTC for solve dates avoids a submission jumping to the previous or
 * next day when the UI is opened in different timezones.
 */
export function formatTimestampDate(timestampSec, includeTime = false) {
  const ts = Number(timestampSec);
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const date = new Date((ts > 1e12 ? Math.floor(ts / 1000) : ts) * 1000);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const base = `${y}-${m}-${d}`;
  if (!includeTime) return base;
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${base} ${hh}:${mm} UTC`;
}

/**
 * Resolve the display value for a solve row. Timestamp-backed rows always use
 * the exact submission instant; legacy rows fall back to their stored date.
 */
export function formatSolvedAtDisplay(problem, includeTime = false) {
  if (!problem) return '';
  const rawTs = Number(problem.solvedTimestamp);
  if (Number.isFinite(rawTs) && rawTs > 0) {
    return formatTimestampDate(rawTs, includeTime);
  }
  return problem.solvedAt || '';
}

function hasVerifiedTimestamp(problem) {
  if (!problem || problem.solvedAtEstimated) return false;
  return Number(problem.solvedTimestamp) > 0;
}

/**
 * Compare two problems chronologically (newest first by default).
 * Rows with verified real timestamps always rank ahead of timestamp-less legacy
 * rows, whether sorted newest-first or oldest-first.
 */
export function compareProblemsChronological(a, b, ascending = false) {
  const realA = hasVerifiedTimestamp(a);
  const realB = hasVerifiedTimestamp(b);
  if (realA !== realB) return realA ? -1 : 1;

  if (realA && realB) {
    const tsA = parseTimestampSec(a);
    const tsB = parseTimestampSec(b);
    if (tsA !== tsB) return ascending ? tsA - tsB : tsB - tsA;
  }

  const dateCmp = String(b.solvedAt || '').localeCompare(String(a.solvedAt || ''));
  if (dateCmp !== 0) return ascending ? -dateCmp : dateCmp;

  const titleCmp = String(a.title || '').localeCompare(String(b.title || ''));
  if (titleCmp !== 0) return titleCmp;

  const numA = Number(a.number) || 0;
  const numB = Number(b.number) || 0;
  if (numA !== numB) return numA - numB;

  return String(a.id || '').localeCompare(String(b.id || ''));
}

/**
 * Normalize solve timestamps without ever fabricating fake 24-hour dates.
 * - Rows with a real Accepted timestamp keep `solvedAtEstimated: false`.
 * - Rows without a real timestamp are cleared to `solvedTimestamp: 0`,
 *   `solvedAt: ''`, and `solvedAtEstimated: true`.
 */
export function assignChronologicalSolveOrder(problems = []) {
  if (!Array.isArray(problems)) return [];
  if (!problems.length) return problems;

  return problems.map((problem) => {
    if (!problem) return problem;
    const rawTs = Number(problem.solvedTimestamp) || 0;
    const ts = rawTs > 1e12 ? Math.floor(rawTs / 1000) : rawTs;

    if (ts > 0 && !problem.solvedAtEstimated) {
      return {
        ...problem,
        solvedTimestamp: ts,
        solvedAt: formatTimestampDate(ts) || problem.solvedAt || '',
        solvedAtEstimated: false,
      };
    }

    return {
      ...problem,
      solvedTimestamp: 0,
      solvedAt: '',
      solvedAtEstimated: true,
    };
  });
}

/**
 * Normalize difficulty across LeetCode, Codeforces numeric ratings, and custom entries
 * into canonical difficulty buckets: 'Easy' | 'Medium' | 'Hard' | 'Unrated'.
 */
export function normalizeDifficultyBucket(difficulty) {
  if (difficulty === null || difficulty === undefined) return 'Unrated';
  const raw = String(difficulty).trim();
  if (!raw) return 'Unrated';

  const lower = raw.toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'medium' || lower === 'med') return 'Medium';
  if (lower === 'hard') return 'Hard';
  if (lower === 'unrated' || lower === 'unknown' || lower === 'n/a') return 'Unrated';

  const rating = Number(raw);
  if (Number.isFinite(rating) && rating > 0) {
    if (rating < 1200) return 'Easy';
    if (rating < 1600) return 'Medium';
    return 'Hard';
  }

  return 'Unrated';
}

/**
 * Stable identity for one Codeforces problem.
 *
 * Codeforces counts a problem once per `contestId + index` (gyms included).
 * Private group / mashup entries can reuse a numeric contest id across
 * different groups, so `groupId` is part of the identity when present.
 * Titles and ratings are deliberately never used: two distinct problems may
 * share a title, and unrated gym problems have no rating at all.
 */
export function getCodeforcesProblemKey(problem) {
  if (!problem) return '';
  const idx = String(problem.index || '').trim().toUpperCase();
  const groupId = String(problem.groupId || problem.group || '').trim();
  const numericContestId = Number(problem.contestId);

  if (Number.isInteger(numericContestId) && numericContestId > 0 && idx) {
    return groupId ? `group-${groupId}-${numericContestId}-${idx}` : `${numericContestId}-${idx}`;
  }

  const problemsetName = String(problem.problemsetName || '').trim().toLowerCase();
  if (problemsetName && idx) {
    return `${problemsetName}-${idx}`;
  }

  const sourceId = String(problem.sourceId || '').trim();
  if (sourceId) return sourceId.toLowerCase();

  // Last resort: preserve the record instead of collapsing every anonymous
  // Codeforces row onto a shared fallback key.
  return String(problem.id || '').trim().toLowerCase();
}

/**
 * Deduplicate problems for analytics safety (matching canonical ID or CF contestId+index).
 */
export function deduplicateProblems(problems = []) {
  const seen = new Map();
  for (const p of problems) {
    if (!p) continue;
    let key = p.id;
    if (p.platform === 'Codeforces') {
      // Gym, mashup, and private group solves dedupe by their real identity,
      // never by title or rating, so 44 accepted problems stay 44.
      const cfKey = getCodeforcesProblemKey(p);
      if (cfKey) key = `cf:${cfKey}`;
    } else if (p.platform === 'LeetCode') {
      const lcKey = p.sourceId || p.titleSlug || p.slug || '';
      if (lcKey) key = `lc:${String(lcKey).toLowerCase()}`;
    }

    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, p);
    } else {
      // Keep the record with richer metadata / notes / earliest solve time.
      // The displayed date is re-derived from the winning timestamp so a
      // later duplicate can never leave a stale date beside a newer timestamp.
      const existingTs = Number(existing.solvedTimestamp) || Infinity;
      const nextTs = Number(p.solvedTimestamp) || Infinity;
      const mergedTs = Math.min(existingTs, nextTs);
      const hasTimestamp = Number.isFinite(mergedTs) && mergedTs > 0;
      seen.set(key, {
        ...existing,
        ...p,
        notes: existing.notes || p.notes || '',
        savedCode: existing.savedCode || p.savedCode || '',
        submittedCode: existing.submittedCode || p.submittedCode || '',
        solvedTimestamp: hasTimestamp ? mergedTs : existing.solvedTimestamp || p.solvedTimestamp || 0,
        solvedAt: hasTimestamp
          ? formatTimestampDate(mergedTs)
          : existing.solvedAt || p.solvedAt || '',
      });
    }
  }
  return [...seen.values()];
}

export const DIFFICULTY_META = {
  Easy: { label: 'Easy', sublabel: 'Easy / <1200', color: '#2EA043' },
  Medium: { label: 'Medium', sublabel: 'Med / 1200–1599', color: '#D29922' },
  Hard: { label: 'Hard', sublabel: 'Hard / 1600+', color: '#F85149' },
  Unrated: { label: 'Unrated', sublabel: 'Unrated / Other', color: '#6E7681' },
};

const PLATFORM_COLORS = ['#2EA043', '#388BFD', '#D29922', '#A371F7', '#F85149', '#39C5CF'];

/**
 * Compute difficulty pie chart slices ensuring slice counts sum strictly to total solved.
 */
export function computeDifficultyBreakdown(problems = []) {
  const unique = deduplicateProblems(problems);
  const counts = { Easy: 0, Medium: 0, Hard: 0, Unrated: 0 };

  for (const p of unique) {
    const bucket = normalizeDifficultyBucket(p.difficulty);
    counts[bucket]++;
  }

  const total = unique.length;
  const keys = counts.Unrated > 0 ? ['Easy', 'Medium', 'Hard', 'Unrated'] : ['Easy', 'Medium', 'Hard'];

  const slices = keys.map((key) => ({
    key,
    label: DIFFICULTY_META[key].label,
    sublabel: DIFFICULTY_META[key].sublabel,
    count: counts[key],
    pct: total > 0 ? Math.round((counts[key] / total) * 1000) / 10 : 0,
    color: DIFFICULTY_META[key].color,
  }));

  return { total, counts, slices };
}

/**
 * Compute platform pie chart slices ensuring slice counts sum strictly to total solved.
 */
export function computePlatformBreakdown(problems = []) {
  const unique = deduplicateProblems(problems);
  const map = new Map();

  for (const p of unique) {
    const plat = (p.platform || 'Other').trim() || 'Other';
    map.set(plat, (map.get(plat) || 0) + 1);
  }

  const total = unique.length;
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const fixedColors = {
    LeetCode: '#D29922',
    Codeforces: '#388BFD',
  };

  let fallbackIdx = 0;
  const slices = sorted.map(([plat, count]) => {
    const color = fixedColors[plat] || PLATFORM_COLORS[fallbackIdx++ % PLATFORM_COLORS.length];
    return {
      key: plat,
      label: plat,
      sublabel: `${count} solved`,
      count,
      pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      color,
    };
  });

  return { total, slices };
}

/**
 * Compute Codeforces rating tier breakdown for PlatformDashboard.
 */
export function computeCodeforcesTierBreakdown(problems = []) {
  const unique = deduplicateProblems(problems);
  const buckets = {
    '800–1100': 0,
    '1200–1500': 0,
    '1600–1900': 0,
    '2000+': 0,
    Unrated: 0,
  };

  for (const p of unique) {
    const r = Number(p.difficulty);
    if (!Number.isFinite(r) || r <= 0) buckets.Unrated++;
    else if (r <= 1100) buckets['800–1100']++;
    else if (r <= 1500) buckets['1200–1500']++;
    else if (r <= 1900) buckets['1600–1900']++;
    else buckets['2000+']++;
  }

  return buckets;
}

/**
 * Compute LeetCode-only Easy / Medium / Hard breakdown slices.
 */
export function computeLeetCodeDifficultyBreakdown(problems = []) {
  const unique = deduplicateProblems(problems).filter(
    (p) => String(p.platform || '').trim().toLowerCase() === 'leetcode'
  );
  const counts = { Easy: 0, Medium: 0, Hard: 0, Unrated: 0 };
  for (const p of unique) {
    counts[normalizeDifficultyBucket(p.difficulty)]++;
  }
  const total = unique.length;
  const keys = counts.Unrated > 0 ? ['Easy', 'Medium', 'Hard', 'Unrated'] : ['Easy', 'Medium', 'Hard'];
  const slices = keys.map((key) => ({
    key,
    label: DIFFICULTY_META[key].label,
    sublabel: key,
    count: counts[key],
    pct: total > 0 ? Math.round((counts[key] / total) * 1000) / 10 : 0,
    color: DIFFICULTY_META[key].color,
  }));
  return { total, counts, slices };
}

/**
 * Compute Codeforces-only rating tier slices for the Dashboard Breakdown card.
 */
export function computeCodeforcesBreakdownSlices(problems = []) {
  const cfProblems = deduplicateProblems(problems).filter(
    (p) => String(p.platform || '').trim().toLowerCase() === 'codeforces'
  );
  const buckets = computeCodeforcesTierBreakdown(cfProblems);
  const total = cfProblems.length;
  const tierColors = {
    '800–1100': '#3FB950',
    '1200–1500': '#58A6FF',
    '1600–1900': '#D29922',
    '2000+': '#F85149',
    Unrated: '#8B949E',
  };
  const slices = Object.entries(buckets).map(([label, count]) => ({
    key: label,
    label,
    sublabel: `CF ${label}`,
    count,
    pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    color: tierColors[label] || '#8B949E',
  }));
  return { total, buckets, slices };
}

/**
 * Compute current solving streak strictly from problems with verified real
 * timestamps (never counting estimated/undated historical imports).
 */
export function computeCurrentStreak(problems = []) {
  const solvedDays = new Set();
  for (const p of problems) {
    if (!p || p.solvedAtEstimated) continue;
    const rawTs = Number(p.solvedTimestamp) || 0;
    if (rawTs <= 0) continue;
    const tsSec = rawTs > 1e12 ? Math.floor(rawTs / 1000) : rawTs;
    solvedDays.add(formatLocalDate(new Date(tsSec * 1000)));
  }
  let streak = 0;
  for (let i = 0; i < 1000; i++) {
    if (solvedDays.has(getLocalDateStr(-i))) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}

/**
 * Compute live progress for a user-configured milestone.
 * milestone: { type: 'solved' | 'cf_solved' | 'cf_rating' | 'streak', target: number, title?: string, createdAt?: string }
 */
export function evaluateMilestone(milestone, stats) {
  if (!milestone || !Number(milestone.target)) return null;
  const target = Math.max(1, Math.round(Number(milestone.target)));
  const type = milestone.type || 'solved';

  let current = 0;
  let unit = 'problems';
  let defaultTitle = `Reach ${target} solved`;

  if (type === 'cf_rating') {
    current = Number(stats.cfRating) || 0;
    unit = 'rating';
    defaultTitle = `Reach ${target} CF rating`;
  } else if (type === 'cf_solved') {
    current = Number(stats.solved) || 0;
    unit = 'problems';
    defaultTitle = `Solve ${target} Codeforces problems`;
  } else if (type === 'streak') {
    current = Number(stats.streak) || 0;
    unit = 'days';
    defaultTitle = `${target}-day streak`;
  } else {
    current = Number(stats.solved) || 0;
    unit = 'problems';
    defaultTitle = `Solve ${target} problems`;
  }

  const pct = Math.min(100, Math.max(0, Math.round((current / target) * 100)));
  const remaining = Math.max(0, target - current);
  const completed = current >= target;

  return {
    type,
    target,
    current,
    remaining,
    pct,
    completed,
    unit,
    title: milestone.title?.trim() || defaultTitle,
  };
}
