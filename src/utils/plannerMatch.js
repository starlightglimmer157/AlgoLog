/**
 * Pure planner helpers: title normalization, solved-problem lookup and progress.
 *
 * Kept free of Firebase/AI imports so the matching rules can be unit-checked in
 * plain Node and reused by the Planner UI.
 */

export function normalizeProblemTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^\s*\d+\s*[.)\-:]+\s*/, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function safePlanUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) {
    try {
      return new URL(value).toString();
    } catch {
      return '';
    }
  }
  return '';
}

export function buildSolvedLookup(problems = []) {
  const byTitle = new Map();
  const bySlug = new Map();
  const byCfCode = new Map();
  const byLcNumber = new Map();

  for (const p of problems) {
    if (!p || !p.title) continue;
    const titleKey = normalizeProblemTitle(p.title);
    if (titleKey && !byTitle.has(titleKey)) byTitle.set(titleKey, p);

    if (p.platform === 'LeetCode') {
      const slug = String(p.sourceId || '').toLowerCase().trim();
      if (slug) bySlug.set(slug, p);
      const num = String(p.number || '').trim();
      if (num) byLcNumber.set(num, p);
    }
    if (p.platform === 'Codeforces') {
      const contestId = String(p.contestId ?? '').trim();
      const index = String(p.index ?? '').trim().toUpperCase();
      if (contestId && index) byCfCode.set(`${contestId}${index}`, p);
    }
  }

  return { byTitle, bySlug, byCfCode, byLcNumber };
}

export function leetcodeSlugFromUrl(url) {
  const match = String(url || '').match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : '';
}

export function codeforcesCodeFrom(value) {
  const text = String(value || '');
  const groupMatch = text.match(
    /codeforces\.com\/group\/[^/?#]+\/contest\/(\d{1,6})\/problem\/([a-z]\d?)/i
  );
  if (groupMatch) return `${groupMatch[1]}${groupMatch[2].toUpperCase()}`;
  // Any contest/gym path, including EDU practice URLs
  // (`/edu/course/…/practice/contest/307093/problem/A`).
  const anywhere = text.match(/(?:contest|gym)\/(\d{1,6})\/problem\/([a-z]\d?)/i);
  if (anywhere) return `${anywhere[1]}${anywhere[2].toUpperCase()}`;
  const fromUrl = text.match(
    /codeforces\.com\/(?:problemset\/problem|contest|gym)\/(\d{1,6})\/(?:problem\/)?([a-z]\d?)/i
  );
  if (fromUrl) return `${fromUrl[1]}${fromUrl[2].toUpperCase()}`;
  const bare = text.match(/^\s*(\d{1,6})\s*([a-z]\d?)\s*$/i);
  if (bare) return `${bare[1]}${bare[2].toUpperCase()}`;
  return '';
}

/**
 * Cross-match one imported planner row against the solved log.
 * Stable identifiers (URL slug, Codeforces contest+index, LeetCode number) are
 * tried before the title so two distinct problems sharing a title never match
 * the wrong solve.
 */
export function findSolvedMatch(item, lookup) {
  if (!item || !lookup) return null;

  const slug = leetcodeSlugFromUrl(item.url);
  if (slug && lookup.bySlug.has(slug)) return lookup.bySlug.get(slug);

  const cfCode = codeforcesCodeFrom(item.url) || codeforcesCodeFrom(item.number);
  if (cfCode && lookup.byCfCode.has(cfCode)) return lookup.byCfCode.get(cfCode);

  const number = String(item.number || '').trim();
  if (number && /^\d{1,4}$/.test(number)) {
    const isCf = /codeforces/i.test(item.platform || '') || /codeforces/i.test(item.url || '');
    if (!isCf && lookup.byLcNumber.has(number)) return lookup.byLcNumber.get(number);
  }

  const titleKey = normalizeProblemTitle(item.title);
  if (titleKey && lookup.byTitle.has(titleKey)) return lookup.byTitle.get(titleKey);

  const titleSlug = slugify(item.title);
  if (titleSlug && lookup.bySlug.has(titleSlug)) return lookup.bySlug.get(titleSlug);

  return null;
}

/** Attach live solved state to a plan without mutating stored data. */
export function computePlannerProgress(plan, problems = []) {
  const items = Array.isArray(plan?.items) ? plan.items : [];
  if (!items.length) {
    return { items: [], total: 0, completed: 0, pending: 0, percent: 0, groups: [] };
  }
  const lookup = buildSolvedLookup(problems);
  let completed = 0;
  const resolved = items.map((item) => {
    const match = findSolvedMatch(item, lookup);
    const solved = Boolean(item.completedAt) || Boolean(match);
    if (solved) completed += 1;
    return {
      ...item,
      solved,
      completedAt: item.completedAt || (match ? new Date().toISOString() : null),
      matchedProblemId: match?.id || item.matchedProblemId || null,
    };
  });

  const groups = [];
  const groupById = new Map();
  for (const item of resolved) {
    const key = item.topic || 'General';
    let group = groupById.get(key);
    if (!group) {
      group = { topic: key, items: [], completed: 0 };
      groupById.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
    if (item.solved) group.completed += 1;
  }

  return {
    items: resolved,
    total: resolved.length,
    completed,
    pending: resolved.length - completed,
    percent: Math.round((completed / resolved.length) * 100),
    groups,
  };
}

export function plannerPracticeUrl(item) {
  const direct = safePlanUrl(item?.url);
  if (direct) return direct;
  if (item?.platform === 'LeetCode' && item?.title) {
    return `https://leetcode.com/problemset/?search=${encodeURIComponent(item.title)}`;
  }
  if (item?.platform === 'Codeforces' && item?.title) {
    return `https://codeforces.com/problemset?order=BY_SOLVED_DESC&search=${encodeURIComponent(
      item.title
    )}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${item?.title || ''} problem`)}`;
}
