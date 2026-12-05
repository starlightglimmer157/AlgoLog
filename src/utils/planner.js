import { Schema, generateJson, fileToInlineData } from './aiClient';
import { normalizeProblemTitle, safePlanUrl, slugify } from './plannerMatch';

/**
 * Universal DSA plan importer.
 *
 * Four sources, one normalized plan shape:
 *  - image   → multimodal extraction
 *  - pdf     → multimodal extraction (multi-page tables)
 *  - xlsx/csv→ parsed in the browser, headers mapped automatically
 *  - url     → readable text through r.jina.ai, roadmap extracted automatically
 *
 * Matching against the solved log lives in `plannerMatch.js`.
 */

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

const EXTRACTION_RULES = [
  'Extract every DSA / competitive-programming practice problem in this source into a structured plan.',
  'For each problem return:',
  '- title: the problem title only (no numbering, no "Solve" prefixes).',
  '- platform: "LeetCode", "Codeforces" or "Other" when the source clearly says so; otherwise "Unknown".',
  '- topic: the section / week / theme it belongs to, e.g. "Week 3 · Graphs" or "Arrays & Hashing".',
  '- difficulty: "Easy", "Medium", "Hard", or the Codeforces rating number when shown; otherwise "".',
  '- number: the platform problem number / contest index when shown (e.g. "146", "1873E"); otherwise "".',
  '- url: the canonical problem link when the source contains one; otherwise "".',
  'Keep the source order. Never invent problems or links. Skip headers, prose, marketing copy and non-problem rows.',
  'planTitle: a short name for the plan (e.g. "Striver A2Z Sheet", "NeetCode 150", "Week 4 Plan").',
].join('\n');

const SPREADSHEET_RULES = [
  'The text below is a spreadsheet/CSV export. Column headers are arbitrary — map them to title, platform, topic,',
  'difficulty, number and url by meaning (e.g. "Problem Name" → title, "Link" → url, "Level" → difficulty).',
  'Ignore empty rows and summary rows.',
].join('\n');

function buildPrompt(extra) {
  return [EXTRACTION_RULES, extra ? `\n${extra}` : '', '\nReturn JSON only.'].join('\n');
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
    items.push({
      id: `pl-${source}-${index}-${slugify(title) || index}`,
      title,
      platform,
      topic: String(row?.topic || 'General').trim() || 'General',
      difficulty: String(row?.difficulty || '').trim(),
      number: String(row?.number || '').trim(),
      url: safePlanUrl(row?.url),
      completedAt: null,
      matchedProblemId: null,
    });
  });
  return items;
}

/* ─── extraction ─────────────────────────────────────────────────────── */

async function extractWithParts(parts) {
  const payload = await generateJson(planSchema, parts, { temperature: 0.1 });
  return {
    name: String(payload?.planTitle || '').trim(),
    items: normalizePlanItems(payload?.items, {
      source: slugify(payload?.planTitle || 'import') || 'import',
    }),
  };
}

export async function extractPlanFromImage(file) {
  const inlineData = await fileToInlineData(file, file.type || 'image/png');
  return extractWithParts([
    {
      text: buildPrompt(
        'The image is a screenshot or photo of a DSA problem list/sheet. Read every problem row it contains.'
      ),
    },
    { inlineData },
  ]);
}

export async function extractPlanFromPdf(file) {
  const inlineData = await fileToInlineData(file, 'application/pdf');
  return extractWithParts([
    {
      text: buildPrompt(
        'The PDF is a DSA study plan / problem sheet. Read every page and keep week or section groupings as the topic.'
      ),
    },
    { inlineData },
  ]);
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
