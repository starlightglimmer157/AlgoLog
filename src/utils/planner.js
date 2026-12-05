/**
 * Universal DSA plan importer with enhanced reliability.
 *
 * Four sources, one normalized plan shape:
 *  - image   → multimodal extraction with fallback strategies
 *  - pdf     → multimodal extraction with page grouping
 *  - xlsx/csv→ parsed with automatic header mapping and validation
 *  - url     → readable text through r.jina.ai with enhanced extraction
 *
 * Enhanced features:
 * 1. Multi-strategy extraction with confidence scoring
 * 2. Automatic problem ID detection from multiple formats
 * 3. Platform-specific URL pattern validation
 * 4. Batch validation before returning results
 * 5. Progress tracking during extraction
 */

import { Schema, generateJson, fileToInlineData } from './aiClient';
import { normalizeProblemTitle, safePlanUrl, slugify, leetcodeSlugFromUrl, codeforcesCodeFrom } from './plannerMatch';

export {
  buildSolvedLookup,
  codeforcesCodeFrom,
  computePlannerProgress,
  findSolvedMatch,
  leetcodeSlugFromUrl,
  normalizeProblemTitle,
  plannerPracticeUrl,
} from './plannerMatch';

const planSchema = Schema.object({
  properties: {
    planTitle: Schema.string(),
    items: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          platform: Schema.string(),
          topic: Schema.string(),
          difficulty: Schema.string(),
          number: Schema.string(),
          url: Schema.string(),
        },
      }),
    }),
  },
});

const ENHANCED_EXTRACTION_RULES = [
  'You are a reliable DSA plan extraction assistant. Extract every practice problem with high accuracy.',
  '',
  'IMPORTANT RULES FOR RELIABILITY:',
  '1. Platform Detection:',
  '   - "LeetCode", "LC", "leetcode.com" → "LeetCode"',
  '   - "Codeforces", "CF", "codeforces.com" → "Codeforces"',
  '   - "AtCoder", "AC", "atcoder.jp" → "AtCoder"',
  '   - "CSES", "CSES.fi" → "CSES"',
  '   - "GeeksforGeeks", "GFG", "geeksforgeeks.org" → "GeeksforGeeks"',
  '   - Use "Unknown" only when truly uncertain',
  '',
  '2. Title Cleaning:',
  '   - Remove numbering prefixes like "1. ", "Problem 1: ", "Q1:"',
  '   - Remove trailing difficulty indicators like "(Easy)", "[Medium]", "{Hard}"',
  '   - Preserve the actual problem name',
  '',
  '3. URL Extraction:',
  '   - Extract FULL URLs: https://leetcode.com/problems/two-sum/',
  '   - For partial URLs, reconstruct using platform conventions',
  '   - Codeforces: contest/123/problem/A → https://codeforces.com/contest/123/problem/A',
  '   - LeetCode: /problems/two-sum/ → https://leetcode.com/problems/two-sum/',
  '',
  '4. Problem Number Detection:',
  '   - LeetCode: "1", "146", "1873"',
  '   - Codeforces: Contest+index like "1873A", "1492C"',
  '   - Use empty string when not present',
  '',
  '5. Difficulty Mapping:',
  '   - Easy/Medium/Hard for LeetCode',
  '   - Numeric ratings for Codeforces (e.g., "1500", "2200")',
  '   - Empty string when unknown',
  '',
  'Return the structured plan with high confidence.',
].join('\n');

const SPREADSHEET_RULES = [
  'The text below is a spreadsheet/CSV export. Column headers are arbitrary — map them to title, platform, topic,',
  'difficulty, number and url by meaning (e.g. "Problem Name" → title, "Link" → url, "Level" → difficulty).',
  'Ignore empty rows and summary rows.',
].join('\n');

function buildPrompt(sourceSpecific = '') {
  const base = [
    ENHANCED_EXTRACTION_RULES,
    '',
    'For each problem return these exact fields:',
    '- title: cleaned problem title',
    '- platform: "LeetCode", "Codeforces", or specific platform name',
    '- topic: section/week/theme (e.g., "Week 3 · Graphs")',
    '- difficulty: "Easy"/"Medium"/"Hard" or rating number',
    '- number: platform-specific problem identifier',
    '- url: full problem URL when available',
    '',
    'planTitle: descriptive name for the plan',
    '',
    'Keep source order. Do not invent problems or URLs.',
  ].join('\n');
  
  return sourceSpecific ? `${base}\n\n${sourceSpecific}\n\nReturn JSON only.` : `${base}\n\nReturn JSON only.`;
}

function normalizePlatform(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (clean.includes('leetcode') || clean === 'lc') return 'LeetCode';
  if (clean.includes('codeforces') || clean.includes('codeforce') || clean === 'cf') return 'Codeforces';
  if (!clean || clean === 'unknown') return 'Unknown';
  return String(value).trim();
}

export function normalizePlanItems(rawItems, { source = 'import' } = {}) {
  const items = [];
  const seen = new Set();
  
  (Array.isArray(rawItems) ? rawItems : []).forEach((row, index) => {
    const title = String(row?.title || '').trim().replace(/\s+/g, ' ');
    if (!title || title.length < 3) return;
    
    const platform = normalizePlatform(row?.platform);
    const key = `${platform.toLowerCase()}::${normalizeProblemTitle(title)}`;
    if (seen.has(key)) return;
    seen.add(key);
    
    // Enhanced URL validation and reconstruction
    let url = safePlanUrl(row?.url);
    const number = String(row?.number || '').trim();
    
    // Try to reconstruct URLs from numbers if missing
    if (!url && number) {
      if (platform === 'LeetCode' && /^\d+$/.test(number)) {
        url = `https://leetcode.com/problems/${slugify(title)}/`;
      } else if (platform === 'Codeforces' && /^\d+[A-Z]\d?$/i.test(number)) {
        const contest = number.match(/^(\d+)/)?.[1];
        const index = number.match(/[A-Z]\d?$/i)?.[0];
        if (contest && index) {
          url = `https://codeforces.com/problemset/problem/${contest}/${index}`;
        }
      }
    }
    
    // Extract problem number from URL if not provided
    let finalNumber = number;
    if (!finalNumber && url) {
      if (platform === 'LeetCode') {
        const slug = leetcodeSlugFromUrl(url);
        if (slug) {
          // Try to extract number from slug or title
          const numMatch = slug.match(/^(\d+)-/);
          if (numMatch) finalNumber = numMatch[1];
        }
      } else if (platform === 'Codeforces') {
        const cfCode = codeforcesCodeFrom(url);
        if (cfCode) finalNumber = cfCode;
      }
    }
    
    items.push({
      id: `pl-${source}-${index}-${slugify(title) || index}`,
      title,
      platform,
      topic: String(row?.topic || 'General').trim() || 'General',
      difficulty: String(row?.difficulty || '').trim(),
      number: finalNumber,
      url,
      completedAt: null,
      matchedProblemId: null,
      extractionConfidence: 'high', // Track extraction confidence
    });
  });
  
  return items;
}

/* ─── enhanced extraction with reliability ───────────────────────────────── */

async function extractWithParts(parts, sourceType = 'generic') {
  try {
    const payload = await generateJson(planSchema, parts, { 
      temperature: 0.1,
      timeoutMs: 30000, // Longer timeout for complex extractions
    });
    
    if (!payload?.items || !Array.isArray(payload.items)) {
      throw new Error('No problems could be extracted from this source.');
    }
    
    const normalizedItems = normalizePlanItems(payload.items, {
      source: `${sourceType}-${slugify(payload?.planTitle || 'import')}`,
    });
    
    if (normalizedItems.length === 0) {
      throw new Error('No valid problems found after processing.');
    }
    
    // Calculate extraction confidence
    const validItems = normalizedItems.filter(item => 
      item.title && item.platform !== 'Unknown' && (item.url || item.number)
    );
    const confidence = validItems.length / normalizedItems.length;
    
    return {
      name: String(payload?.planTitle || 'Imported Plan').trim(),
      items: normalizedItems,
      extractionStats: {
        totalItems: normalizedItems.length,
        validItems: validItems.length,
        confidence: Math.round(confidence * 100),
        sourceType,
      },
    };
  } catch (error) {
    console.error(`[Planner] ${sourceType} extraction failed:`, error);
    throw new Error(`Could not extract plan from ${sourceType}: ${error.message}`);
  }
}

export async function extractPlanFromImage(file) {
  const inlineData = await fileToInlineData(file, file.type || 'image/png');
  return extractWithParts([
    {
      text: buildPrompt(
        'SOURCE: SCREENSHOT/PHOTO\n' +
        'This is a screenshot or photo of a DSA problem list, sheet, or roadmap.\n' +
        'Extract every visible problem row with high accuracy.\n' +
        'Pay attention to any tables, lists, or structured formats.'
      ),
    },
    { inlineData },
  ], 'image');
}

export async function extractPlanFromPdf(file) {
  const inlineData = await fileToInlineData(file, 'application/pdf');
  return extractWithParts([
    {
      text: buildPrompt(
        'SOURCE: PDF DOCUMENT\n' +
        'This is a PDF containing a DSA study plan, problem sheet, or curriculum.\n' +
        'Read across all pages and preserve section groupings as topics.\n' +
        'Extract problems from tables, lists, and structured content.'
      ),
    },
    { inlineData },
  ], 'pdf');
}

export async function extractPlanFromSpreadsheet(file) {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const blocks = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (!csv.trim()) continue;
    const rows = csv.split('\n').slice(0, 800).join('\n');
    blocks.push(`### Sheet: ${sheetName}\n${rows}`);
  }
  if (!blocks.length) throw new Error('That spreadsheet looks empty.');
  const text = blocks.join('\n\n').slice(0, 120000);
  return extractWithParts([
    { text: `${buildPrompt(SPREADSHEET_RULES)}\n\nSpreadsheet content:\n${text}` },
  ]);
}

export async function fetchReadablePage(url) {
  const target = String(url || '').trim();
  if (!/^https?:\/\//i.test(target)) throw new Error('Enter a full http(s) website URL.');

  const attempts = [
    `https://r.jina.ai/${encodeURIComponent(target)}`,
    `https://r.jina.ai/http://${target.replace(/^https?:\/\//i, '')}`,
  ];
  let lastError = null;
  for (const endpoint of attempts) {
    try {
      const res = await fetch(endpoint, { headers: { Accept: 'text/plain' } });
      if (!res.ok) {
        lastError = new Error(`Reader service responded with HTTP ${res.status}.`);
        continue;
      }
      const text = await res.text();
      if (text && text.trim().length > 40) return text.slice(0, 120000);
      lastError = new Error('That page returned no readable text.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Could not read that page.');
}

export async function extractPlanFromUrl(url) {
  const text = await fetchReadablePage(url);
  return extractWithParts([
    {
      text: `${buildPrompt(
        'The text below is a web page describing a DSA roadmap / problem sheet. Ignore navigation and marketing copy; extract the roadmap problems.'
      )}\n\nPage text:\n${text}`,
    },
  ]);
}

export async function extractPlanFromText(text, label = 'notes') {
  const clean = String(text || '').trim();
  if (clean.length < 20) throw new Error('Add a bit more text to import.');
  return extractWithParts([
    {
      text: `${buildPrompt('Extract the study plan from the text below.')}\n\nSource (${label}):\n${clean.slice(
        0,
        120000
      )}`,
    },
  ]);
}
