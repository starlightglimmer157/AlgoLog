import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Schema, generateJson } from './aiClient';
import { PRIMARY_CATEGORY_TITLES } from './aiClassifier';
import { buildPatternIndex, CORE_CATEGORIES } from './categories';
import { compareProblemsChronological, normalizeDifficultyBucket } from './analytics';
import { CURATED_STARTER_PROBLEMS } from './curatedProblems';
import { db } from '../firebase';

/**
 * AI next-problem recommender for LeetCode + Codeforces.
 *
 * Inputs: the last 12 solves across both platforms, the 16-category solve
 * counts (weak patterns highlighted), the difficulty / CF-rating profile and
 * the full already-solved list (so nothing solved is ever suggested again).
 */

export const RECOMMENDATION_PLATFORMS = ['All', 'LeetCode', 'Codeforces'];

const recommendationSchema = Schema.object({
  properties: {
    recommendations: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          platform: Schema.enumString({ enum: ['LeetCode', 'Codeforces'] }),
          problemId: Schema.string(),
          url: Schema.string(),
          difficulty: Schema.string(),
          primaryCategory: Schema.enumString({ enum: PRIMARY_CATEGORY_TITLES }),
          subPattern: Schema.string(),
          step: Schema.string(),
          reason: Schema.string(),
        },
      }),
    }),
  },
});

function normalizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function latestFirst(problems) {
  return [...problems].sort((a, b) => compareProblemsChronological(a, b, false));
}

function categoryCounts(problems) {
  const index = buildPatternIndex(problems);
  return index.categories.map((category) => ({
    title: category.title,
    count: category.count,
  }));
}

function difficultyMix(problems) {
  const mix = { Easy: 0, Medium: 0, Hard: 0, Unrated: 0 };
  for (const p of problems) mix[normalizeDifficultyBucket(p.difficulty)] += 1;
  return mix;
}

function safeRecommendationUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host !== 'leetcode.com' && host !== 'www.leetcode.com' && host !== 'codeforces.com' && host !== 'www.codeforces.com') {
      return '';
    }
    return url.toString();
  } catch {
    return '';
  }
}

function describePlatformRule(platform, cfRating) {
  if (platform === 'LeetCode') {
    return 'Every recommendation must be a LeetCode problem (platform = "LeetCode").';
  }
  if (platform === 'Codeforces') {
    const band = cfRating
      ? `between ${cfRating + 100} and ${cfRating + 300} (the user's current rating is ${cfRating})`
      : 'between 800 and 1400 because the user has no rated Codeforces history yet';
    return `Every recommendation must be a Codeforces problem (platform = "Codeforces") with a rating ${band}. Put the rating number in the difficulty field.`;
  }
  return 'Mix both platforms; when you pick Codeforces, keep its rating between +100 and +300 of the user\'s rating. Never return more than 2 problems from the same platform when the count is 3 or more.';
}

function buildPrompt({ problems, platform, topic, count, cfRating }) {
  const ordered = latestFirst(problems);
  const recent = ordered.slice(0, 12).map((p) => ({
    title: p.title,
    platform: p.platform,
    difficulty: p.difficulty,
    category: p.primaryCategory || '',
    subPattern: p.subPattern || '',
    solvedAt: p.solvedAt || '',
  }));
  const counts = categoryCounts(problems);
  const mix = difficultyMix(problems);
  const allCategories = CORE_CATEGORIES.map((c) => c.title);
  const weakest = [...counts].sort((a, b) => a.count - b.count).slice(0, 5);
  const solvedTitles = [...new Set(problems.map((p) => String(p.title || '').trim()).filter(Boolean))];
  const stepsRule = topic
    ? 'Return exactly 4 items in this order: 1 Warmup, 2 Core Pattern, 1 Stretch. Set `step` to "Warmup", "Core Pattern" or "Stretch".'
    : `Return exactly ${count} items. Set \`step\` to "Next Step".`;

  return [
    'You are AlgoLog\'s competitive-programming coach recommending the next problems to solve.',
    '',
    'USER PROFILE',
    `- Total solved: ${problems.length}`,
    `- Codeforces rating: ${cfRating || 'unrated'}`,
    `- Difficulty mix: Easy ${mix.Easy}, Medium ${mix.Medium}, Hard ${mix.Hard}, Unrated ${mix.Unrated}`,
    `- Solve count per core category: ${counts.map((c) => `${c.title}: ${c.count}`).join('; ')}`,
    `- Weakest categories: ${weakest.map((c) => c.title).join(', ')}`,
    `- Last 12 solved (newest first): ${JSON.stringify(recent)}`,
    '',
    'CATEGORY VOCABULARY (primaryCategory must be one of these exact strings)',
    allCategories.join(' | '),
    '',
    'ALREADY SOLVED — never recommend any of these again:',
    solvedTitles.join(' | ') || '(none)',
    '',
    'TASK',
    topic
      ? `Build a 4-step practice progression for the "${topic}" pattern that is tailored to this user.`
      : `Recommend ${count} personalized next-step problems that build directly on the user's recent solves.`,
    stepsRule,
    '',
    'HARD RULES',
    `- ${describePlatformRule(platform, cfRating)}`,
    '- Recommendations must be real, existing, well-known problems — never invent titles.',
    '- No problem may repeat the ALREADY SOLVED list above, and no duplicates inside your answer.',
    '- Prefer the user\'s weakest categories unless the recent solves clearly point at one pattern.',
    '- `url` must be the canonical problem URL (https://leetcode.com/problems/<slug>/ or https://codeforces.com/problemset/problem/<contest>/<index>).',
    '- `problemId` is a short label such as "LC 146" or "CF 1873E".',
    '- `reason` is one sentence (max 18 words) explaining why this is the logical next step now.',
    '- `subPattern` is a 1-3 word technique label; it must differ from primaryCategory.',
    topic ? `- Every recommendation must belong to the "${topic}" pattern.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * @returns {Promise<{recommendations:Array, generatedAt:string, platform:string, topic:string|null}>}
 */
export async function recommendProblems({
  problems = [],
  platform = 'All',
  topic = null,
  count = 3,
  cfRating = 0,
} = {}) {
  const unique = [];
  const seen = new Set();
  for (const p of problems) {
    if (!p || !p.title) continue;
    const key = p.id || `${p.platform}:${p.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }

  const solvedTitles = new Set(unique.map((p) => normalizeTitle(p.title)));
  const payload = await generateJson(
    recommendationSchema,
    buildPrompt({ problems: unique, platform, topic, count, cfRating }),
    { temperature: 0.45 }
  );

  const rows = Array.isArray(payload?.recommendations) ? payload.recommendations : [];
  const picked = [];
  const pickedKeys = new Set();

  for (const row of rows) {
    const title = String(row?.title || '').trim();
    if (!title) continue;
    const key = normalizeTitle(title);
    if (!key || solvedTitles.has(key) || pickedKeys.has(key)) continue;

    const rowPlatform = row.platform === 'Codeforces' ? 'Codeforces' : 'LeetCode';
    if (platform !== 'All' && rowPlatform !== platform) continue;

    const categoryId = CORE_CATEGORIES.find(
      (c) => c.title.toLowerCase() === String(row.primaryCategory || '').trim().toLowerCase()
    );
    if (!categoryId) continue;

    pickedKeys.add(key);
    picked.push({
      title,
      platform: rowPlatform,
      problemId: String(row.problemId || ''),
      url: safeRecommendationUrl(row.url),
      difficulty: String(row.difficulty || ''),
      primaryCategory: categoryId.title,
      subPattern: String(row.subPattern || '').trim(),
      step: String(row.step || (topic ? 'Core Pattern' : 'Next Step')).trim(),
      reason: String(row.reason || '').trim(),
    });
    if (picked.length >= count) break;
  }

  return {
    recommendations: picked,
    generatedAt: new Date().toISOString(),
    platform,
    topic: topic || null,
    solvedCount: unique.length,
    source: 'ai',
  };
}

/**
 * Deterministic curated starter set for immediate display (zero empty states,
 * zero loading blockers). Excludes anything the user already solved.
 */
export function getCuratedFallbackRecommendations({
  problems = [],
  platform = 'All',
  topic = null,
  count = 3,
  cfRating = 0,
} = {}) {
  const solvedTitles = new Set(problems.map((p) => normalizeTitle(p?.title)).filter(Boolean));
  const solvedSlugs = new Set(
    problems
      .map((p) => String(p?.sourceId || '').toLowerCase())
      .filter(Boolean)
  );

  const candidates = CURATED_STARTER_PROBLEMS.filter((item) => {
    if (solvedTitles.has(normalizeTitle(item.title))) return false;
    const slugMatch = item.url.match(/\/problems\/([^/]+)\//);
    if (slugMatch && solvedSlugs.has(slugMatch[1].toLowerCase())) return false;
    if (platform !== 'All' && item.platform !== platform) return false;
    if (topic && item.primaryCategory.toLowerCase() !== String(topic).trim().toLowerCase()) return false;
    return true;
  });

  // If topic filter had fewer than `count` matches for a single platform, relax topic or rating cleanly
  const pool = candidates.length
    ? candidates
    : CURATED_STARTER_PROBLEMS.filter((item) => {
        if (solvedTitles.has(normalizeTitle(item.title))) return false;
        if (platform !== 'All' && item.platform !== platform) return false;
        return true;
      });

  // Prefer Codeforces items near user's rating when rating is known
  const scored = [...pool].sort((a, b) => {
    if (cfRating > 0 && a.platform === 'Codeforces' && b.platform === 'Codeforces') {
      const da = Math.abs((Number(a.difficulty) || 1200) - (cfRating + 200));
      const db = Math.abs((Number(b.difficulty) || 1200) - (cfRating + 200));
      return da - db;
    }
    return 0;
  });

  const picked = [];
  if (platform === 'All' && !topic && count >= 3) {
    // Mix LeetCode and Codeforces so both platforms appear on Dashboard
    const lc = scored.filter((x) => x.platform === 'LeetCode');
    const cf = scored.filter((x) => x.platform === 'Codeforces');
    if (lc[0]) picked.push(lc[0]);
    if (cf[0]) picked.push(cf[0]);
    for (const item of scored) {
      if (picked.length >= count) break;
      if (!picked.includes(item)) picked.push(item);
    }
  } else {
    picked.push(...scored.slice(0, count));
  }

  return {
    recommendations: picked.map((item) => ({
      ...item,
      step: topic ? item.step || 'Core Pattern' : 'Next Step',
    })),
    generatedAt: new Date().toISOString(),
    platform,
    topic: topic || null,
    solvedCount: problems.length,
    source: 'curated',
  };
}

/* ─── Firestore cache: users/{uid}/aiRecommendations/{key} ───────────── */

const LOCAL_PREFIX = 'algolog-ai-rec-v1';

function docKey(key) {
  return String(key || 'default')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 120);
}

function localKey(uid, key) {
  return `${LOCAL_PREFIX}:${uid || 'local'}:${docKey(key)}`;
}

export function recommendationCacheKey({ scope = 'next', topic, platform }) {
  return `${scope}--${topic ? normalizeTitle(topic).replace(/\s+/g, '-') : 'all'}--${platform ||
    'All'}`;
}

export async function loadCachedRecommendations(uid, key) {
  if (uid && db) {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'aiRecommendations', docKey(key)));
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data?.recommendations) && data.recommendations.length) return data;
        return null;
      }
      return null;
    } catch (err) {
      console.warn('[aiRecommendations] cache read failed:', err?.code || err?.message);
      return null;
    }
  }
  try {
    const raw = localStorage.getItem(localKey(uid, key));
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.recommendations) && parsed.recommendations.length) return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function saveCachedRecommendations(uid, key, payload) {
  if (!payload) return;
  if (uid && db) {
    try {
      await setDoc(doc(db, 'users', uid, 'aiRecommendations', docKey(key)), payload, { merge: true });
      return;
    } catch (err) {
      console.warn('[aiRecommendations] cache write failed:', err?.code || err?.message);
    }
  }
  try {
    localStorage.setItem(localKey(uid, key), JSON.stringify(payload));
  } catch {}
}
