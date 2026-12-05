import { Schema, generateJson } from './aiClient.js';
import {
  CORE_CATEGORIES,
  categoryIdFromTitle,
  collectProblemTagStrings,
  getProblemPatternMeta,
} from './categories.js';

/**
 * Semantic pattern classifier.
 *
 * LeetCode tags almost every problem with `Array`, and Codeforces tags most
 * problems with `implementation`, so the tag → category resolver keeps dumping
 * unrelated problems into `Arrays & Hashing`. The classifier reads the actual
 * problem identity (title, platform, id, difficulty, raw tags) and picks the
 * single core technique the optimal solution needs.
 *
 * Classification always resolves to one of the 16 core categories: if the
 * semantic service is unavailable, the deterministic platform-tag mapping in
 * `categories.js` supplies the assignment so nothing is ever left uncategorized.
 */

export const PRIMARY_CATEGORY_TITLES = CORE_CATEGORIES.map((category) => category.title);

const classificationSchema = Schema.object({
  properties: {
    problems: Schema.array({
      items: Schema.object({
        properties: {
          id: Schema.string(),
          primaryCategory: Schema.enumString({ enum: PRIMARY_CATEGORY_TITLES }),
          subPattern: Schema.string(),
        },
      }),
    }),
  },
});

/** True when the problem already has one of the 16 canonical categories. */
export function hasValidPrimaryCategory(problem) {
  return Boolean(categoryIdFromTitle(problem?.primaryCategory));
}

export function isAiCategorized(problem) {
  return hasValidPrimaryCategory(problem) && problem?.categorizedBy === 'ai';
}

/**
 * Deterministic fallback assignment derived from the platform tags. Always
 * returns a canonical category, so `Uncategorized` can never appear.
 */
export function getDeterministicClassification(problem) {
  const meta = getProblemPatternMeta(problem);
  // Always use the canonical primary category title (e.g., "Dynamic Programming")
  // as the stored primaryCategory. Sub-patterns like "1D DP" / "2D DP" / "Kadane's Algorithm"
  // live only in subPattern so they appear as pill badges, not as separate cards.
  const primaryCategory = meta.primaryCategory.title;
  return {
    id: String(problem?.id || ''),
    primaryCategory,
    subPattern: String(meta.subPattern || '').trim().slice(0, 60),
    categorizedBy: 'auto',
  };
}

function toBatchPayload(problem) {
  return {
    id: String(problem.id),
    title: String(problem.title || 'Untitled'),
    platform: String(problem.platform || 'Unknown'),
    problemId: String(problem.number || problem.sourceId || problem.id || ''),
    difficulty: String(problem.difficulty || 'Unrated'),
    rawTags: collectProblemTagStrings(problem).slice(0, 12),
  };
}

function buildClassificationPrompt(batch) {
  return [
    'You are AlgoLog\'s algorithm-pattern classifier.',
    '',
    'Assign each problem exactly ONE canonical primary category from this closed list:',
    PRIMARY_CATEGORY_TITLES.join(' | '),
    '',
    'Rules:',
    '- Do NOT default a problem to "Arrays & Hashing" just because "Array" is in its tags.',
    '  Identify the core algorithmic technique required for the optimal solution',
    '  (e.g. Two Pointers, Sliding Window, Binary Search, Greedy, Dynamic Programming).',
    '- Only assign "Arrays & Hashing" when hashing, frequency counting, or basic array/string',
    '  manipulation is genuinely the primary technique.',
    '- "implementation", "brute force", "math", "constructive algorithms" and "data structures"',
    '  are generic Codeforces tags: look at the problem name and id and infer the real pattern.',
    '- Codeforces problems must still map to one of the 16 categories (Greedy, Dynamic Programming,',
    '  Graphs, Math & Geometry, Binary Search, Intervals, Bit Manipulation, ...), never to Arrays & Hashing',
    '  unless the solution is really about counting/arrays/hashing.',
    '- subPattern is a short 1-3 word technique label for the "Other Topics" drawer,',
    '  e.g. "Prefix Sum", "Kadane\'s Algorithm", "Slow & Fast Pointers", "Dutch National Flag",',
    '  "Constructive Algorithms", "Topological Sort", "Digit DP", "Two Heaps".',
    '  It must not repeat the primaryCategory name.',
    '- Return one object per input problem, reusing the exact `id` you were given.',
    '',
    'Problems to classify (JSON):',
    JSON.stringify(batch.map(toBatchPayload)),
  ].join('\n');
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Classify problems in batches of ~25.
 *
 * @param {Array} problems problems to classify
 * @param {Object} opts
 * @param {number} [opts.batchSize]
 * @param {(done:number, total:number)=>void} [opts.onProgress]
 * @param {(assignments: Array<{id,primaryCategory,subPattern}>)=>Promise<void>|void} [opts.onBatch]
 * @returns {Promise<Array<{id,primaryCategory,subPattern}>>}
 */
export async function classifyProblemsWithAI(
  problems = [],
  { batchSize = 25, onProgress, onBatch } = {}
) {
  const list = problems.filter((p) => p && p.id && p.title);
  const batches = chunk(list, Math.max(1, batchSize));
  const assignments = [];
  let done = 0;

  for (const batch of batches) {
    let rows = [];
    try {
      const payload = await generateJson(classificationSchema, buildClassificationPrompt(batch), {
        temperature: 0.1,
      });
      rows = Array.isArray(payload?.problems) ? payload.problems : [];
    } catch {
      // The caller supplies deterministic fallback assignments for this batch.
      rows = [];
    }

    const batchIds = new Set(batch.map((p) => String(p.id)));
    const parsed = [];

    for (const row of rows) {
      const id = String(row?.id || '');
      if (!batchIds.has(id)) continue;
      const categoryId = categoryIdFromTitle(row?.primaryCategory);
      if (!categoryId) continue;
      const category = CORE_CATEGORIES.find((c) => c.id === categoryId);
      parsed.push({
        id,
        primaryCategory: category.title,
        subPattern: String(row?.subPattern || '').trim().slice(0, 60),
        categorizedBy: 'ai',
      });
    }

    if (parsed.length) {
      assignments.push(...parsed);
      if (onBatch) await onBatch(parsed);
    }

    done += batch.length;
    if (onProgress) onProgress(Math.min(done, list.length), list.length);
  }

  return assignments;
}
