import { AI_MODEL_ID, Schema, generateJson } from './aiClient';

/**
 * AI "core trick + complexity" insight for the Notes drawer.
 *
 * Uses the unified AI client with a JSON `responseSchema` so the model always
 * returns the three fields the drawer renders. The caller caches the result on
 * the Firestore problem document, so re-opening a problem never spends another
 * request.
 *
 * Enhanced with executive summary mode and forceNew options for retry functionality.
 */

export const INSIGHT_MODEL_ID = AI_MODEL_ID;

const insightSchema = Schema.object({
  properties: {
    coreTrick: Schema.string(),
    timeComplexity: Schema.string(),
    spaceComplexity: Schema.string(),
  },
  required: ['coreTrick', 'timeComplexity', 'spaceComplexity'],
});

const executiveSummarySchema = Schema.object({
  properties: {
    executiveSummary: Schema.string(),
  },
  required: ['executiveSummary'],
});

function collectTopics(problem) {
  const raw = [...(problem?.topics || []), ...(problem?.tags || [])];
  const seen = new Set();
  const out = [];
  for (const tag of raw) {
    const clean = String(tag ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function buildInsightPrompt(problem = {}, options = {}) {
  const topics = collectTopics(problem);
  const difficulty = String(problem.difficulty || 'Unrated');
  const rating = /^\d+$/.test(difficulty) ? ` (Codeforces rating ${difficulty})` : '';
  
  const isSummaryMode = options.summaryMode === true;
  
  if (isSummaryMode) {
    return [
      'You are an expert competitive-programming coach writing an executive summary.',
      '',
      `Title: ${problem.title || 'Untitled'}`,
      `Platform: ${problem.platform || 'Unknown'}`,
      `Problem ID: ${problem.number || problem.sourceId || problem.id || 'unknown'}`,
      `Difficulty: ${difficulty}${rating}`,
      `Topics: ${topics.length ? topics.join(', ') : 'unknown'}`,
      '',
      'Provide a 1-2 sentence executive summary that captures:',
      '- The core algorithmic challenge',
      '- The optimal approach in simplest terms',
      '- Why this pattern matters',
      '',
      'Example: "This is a classic sliding window problem where we track maximum frequency to determine the longest substring. The O(n) time and O(k) space solution demonstrates the two-pointer pattern for substring optimization."',
    ].join('\n');
  }

  return [
    'You are an expert competitive-programming coach writing a compact revision card.',
    '',
    `Title: ${problem.title || 'Untitled'}`,
    `Platform: ${problem.platform || 'Unknown'}`,
    `Problem ID: ${problem.number || problem.sourceId || problem.id || 'unknown'}`,
    `Difficulty: ${difficulty}${rating}`,
    `Topics: ${topics.length ? topics.join(', ') : 'unknown'}`,
    '',
    'Return a concise 3-4 line summary with exactly these three parts:',
    '1. coreTrick: the exact algorithmic insight or invariant behind the optimal solution — 2-3 crisp sentences, no fluff, no restating the statement.',
    '2. timeComplexity: the optimal time complexity such as "O(n log n)", followed by one short clause explaining why.',
    '3. spaceComplexity: the optimal auxiliary space complexity such as "O(1)", followed by one short clause explaining why.',
    'Be concrete and correct. Describe the intended optimal approach, not a brute force.',
  ].join('\n');
}

/**
 * Generate and return `{ coreTrick, timeComplexity, spaceComplexity, generatedAt }`.
 * The caller persists the returned object on the problem document.
 */
export async function generateProblemInsight(problem, options = {}) {
  const { forceNew = false, summaryMode = false } = options;
  
  if (summaryMode) {
    const parsed = await generateJson(executiveSummarySchema, buildInsightPrompt(problem, { summaryMode: true }), { 
      temperature: 0.3,
    });
    const executiveSummary = String(parsed?.executiveSummary || '').trim();
    if (!executiveSummary) {
      throw new Error('Executive summary generation failed.');
    }
    return {
      executiveSummary,
      generatedAt: new Date().toISOString(),
    };
  }

  const parsed = await generateJson(insightSchema, buildInsightPrompt(problem), { 
    temperature: forceNew ? 0.4 : 0.2,
  });
  
  const coreTrick = String(parsed?.coreTrick || '').trim();
  const timeComplexity = String(parsed?.timeComplexity || '').trim();
  const spaceComplexity = String(parsed?.spaceComplexity || '').trim();
  
  if (!coreTrick || !timeComplexity || !spaceComplexity) {
    throw new Error('The solution summary came back incomplete. Try again in a moment.');
  }
  
  return {
    coreTrick,
    timeComplexity,
    spaceComplexity,
    generatedAt: new Date().toISOString(),
  };
}
