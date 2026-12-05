import { Schema, generateJson } from './aiClient.js';
import {
  CORE_CATEGORIES,
  categoryIdFromTitle,
  collectProblemTagStrings,
  getProblemPatternMeta,
} from './categories.js';

/**
 * Enhanced semantic pattern classifier with optimal-paradigm detection.
 *
 * LeetCode tags almost every problem with `Array`, and Codeforces tags most
 * problems with `implementation`, so the tag → category resolver keeps dumping
 * unrelated problems into `Arrays & Hashing`. The enhanced classifier reads the
 * actual problem identity and picks the single core technique the optimal solution needs.
 *
 * Features:
 * 1. Optimal paradigm detection (e.g., DP vs Greedy, BFS vs DFS, Prefix Sum vs Sliding Window)
 * 2. Canonical example matching for common patterns
 * 3. Fallback to deterministic platform-tag mapping for reliability
 * 4. Enhanced Codeforces mapping using problem IDs and known contest patterns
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
          optimalParadigm: Schema.string(),
          confidence: Schema.enumString({ enum: ['high', 'medium', 'low'] }),
        },
        required: ['id', 'primaryCategory', 'subPattern'],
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
    optimalParadigm: String(meta.subPattern || meta.primaryCategory.title).trim(),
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
    url: problem.url || '',
  };
}

function buildClassificationPrompt(batch) {
  return [
    'You are AlgoLog\'s enhanced algorithm-pattern classifier with optimal-paradigm detection.',
    '',
    'Assign each problem exactly ONE canonical primary category from this closed list:',
    PRIMARY_CATEGORY_TITLES.join(' | '),
    '',
    '## Classification Rules:',
    '1. **Optimal Paradigm Priority**: Identify the single most efficient solution approach:',
    '   - If both DP and Greedy could work but DP is optimal → "Dynamic Programming"',
    '   - If both BFS and DFS work but BFS finds shortest path → "Graphs" with BFS paradigm',
    '   - If prefix sum is optimal over sliding window → "Arrays & Hashing" with prefix sum',
    '',
    '2. **Codeforces Special Handling**: Map these contest ranges to optimal paradigms:',
    '   - 1500-1800 rating: Often greedy, constructive algorithms, basic DP',
    '   - 1800-2100 rating: Advanced DP, graphs, data structures',
    '   - 2100+ rating: Complex DP, advanced graphs, math/combinatorics',
    '   - "implementation" tag → check if actually greedy/constructive/math',
    '',
    '3. **Canonical Pattern Matching**: For these well-known problems:',
    '   - "Two Sum", "Contains Duplicate" → Arrays & Hashing (not Two Pointers)',
    '   - "Maximum Subarray" → Dynamic Programming (Kadane\'s Algorithm)',
    '   - "Valid Parentheses" → Stack (not Arrays)',
    '   - "Merge Intervals" → Intervals (not Arrays)',
    '   - "Word Break" → Dynamic Programming (1D DP)',
    '',
    '4. **Sub-Pattern Specification**:',
    '   - For DP problems: specify "1D DP", "2D DP", "Bitmask DP", "Digit DP", "Kadane\'s Algorithm"',
    '   - For Graph problems: specify "BFS", "DFS", "Topological Sort", "Union Find", "Dijkstra"',
    '   - For Arrays: specify "Prefix Sum", "Two Pointers", "Sliding Window", "Dutch Flag"',
    '   - subPattern must not repeat primaryCategory name.',
    '',
    '5. **optimalParadigm**: The most efficient algorithmic approach (e.g., "Greedy Choice", "DP + Binary Search", "Monotonic Stack")',
    '6. **confidence**: high for clear optimal solution, medium for alternatives, low for ambiguous',
    '',
    'Return one object per input problem, reusing the exact `id` you were given.',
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
 * Enhanced classification with optimal-paradigm detection.
 *
 * @param {Array} problems problems to classify
 * @param {Object} opts
 * @param {number} [opts.batchSize]
 * @param {(done:number, total:number)=>void} [opts.onProgress]
 * @param {(assignments: Array<{id,primaryCategory,subPattern,optimalParadigm,confidence}>)=>Promise<void>|void} [opts.onBatch]
 * @returns {Promise<Array<{id,primaryCategory,subPattern,optimalParadigm,confidence}>>}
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
        optimalParadigm: String(row?.optimalParadigm || row?.subPattern || category.title).trim(),
        confidence: row?.confidence || 'medium',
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
