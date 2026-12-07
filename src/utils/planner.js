/**
 * Universal DSA plan importer with Google Sheets, arbitrary web URLs,
 * Excel/CSV, PDF, and image screenshot support.
 */

import { Schema, generateJson, fileToInlineData } from './aiClient';
import {
  normalizeProblemTitle,
  safePlanUrl,
  slugify,
  leetcodeSlugFromUrl,
  codeforcesCodeFrom,
} from './plannerMatch';

export {
  NEETCODE_OPTIONS,
  buildNeetCodePlan,
  detectNeetCodeRoadmap,
  getNeetCodeRoadmap,
} from '../data/neetcodeRoadmaps';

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
  '   - If a problem is well-known on LeetCode (e.g., Two Sum, Reverse Linked List, Merge Intervals) and no platform is stated, default to "LeetCode".',
  '   - If a problem has a Codeforces contest/index code (e.g. 1873A, 4A, 71A), set platform to "Codeforces".',
  '   - AlgoLog only supports LeetCode and Codeforces; skip rows explicitly from other platforms.',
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
    '- platform: "LeetCode" or "Codeforces"',
    '- topic: section/week/theme (e.g., "Arrays & Hashing", "Week 3 · Graphs")',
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
  if (!clean || clean.includes('leetcode') || clean === 'lc') return 'LeetCode';
  if (clean.includes('codeforces') || clean.includes('codeforce') || clean === 'cf') return 'Codeforces';
  return 'Unsupported';
}

export function normalizePlanItems(rawItems, { source = 'import' } = {}) {
  const items = [];
  const seen = new Set();

  (Array.isArray(rawItems) ? rawItems : []).forEach((row, index) => {
    const title = String(row?.title || '').trim().replace(/\s+/g, ' ');
    if (!title || title.length < 2) return;

    const platform = normalizePlatform(row?.platform);
    if (platform === 'Unsupported') return;

    let url = safePlanUrl(row?.url);
    const number = String(row?.number || '').trim();

    // Preserve distinct Codeforces problems that share a title by keying on
    // the contest+index / URL whenever one is available.
    const identity = number || url || normalizeProblemTitle(title);
    const key = `${platform.toLowerCase()}::${identity.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);

    if (!url) {
      if (platform === 'LeetCode') {
        url = `https://leetcode.com/problems/${slugify(title)}/`;
      } else if (platform === 'Codeforces' && /^\d+[A-Z]\d?$/i.test(number)) {
        const contest = number.match(/^(\d+)/)?.[1];
        const idx = number.match(/[A-Z]\d?$/i)?.[0];
        if (contest && idx) {
          url = `https://codeforces.com/problemset/problem/${contest}/${idx}`;
        }
      }
    }

    let finalNumber = number;
    if (!finalNumber && url) {
      if (platform === 'LeetCode') {
        const slug = leetcodeSlugFromUrl(url);
        const numMatch = slug?.match(/^(\d+)-/);
        if (numMatch) finalNumber = numMatch[1];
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
      extractionConfidence: 'high',
    });
  });

  return items;
}

function titleFromLeetCodeSlug(slug) {
  return String(slug || '')
    .replace(/^\d+-/, '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Deterministic spreadsheet row extractor: scans CSV/XLSX rows for LeetCode/Codeforces
 * URLs, problem titles, difficulty badges, and section headings so sheets import
 * reliably even when AI models return empty or truncated JSON.
 */
function parseSpreadsheetRowsDeterministically(rows2d, defaultTopic = 'General') {
  const extracted = [];
  let currentTopic = defaultTopic;

  for (const row of rows2d) {
    const cells = (Array.isArray(row) ? row : [])
      .map((c) => String(c ?? '').trim())
      .filter(Boolean);
    if (!cells.length) continue;

    // Detect single-cell section headers (e.g., "Day 1: Arrays", "Dynamic Programming", "Week 2")
    const hasUrl = cells.some((c) => /https?:\/\//i.test(c));
    if (!hasUrl && cells.length === 1 && cells[0].length >= 3 && cells[0].length <= 60) {
      const candidate = cells[0].replace(/^#+\s*/, '').trim();
      if (!/^(problem|title|name|link|url|difficulty|status|done|topic|s\.?no|#)$/i.test(candidate)) {
        currentTopic = candidate;
      }
      continue;
    }

    // Skip table header rows
    const joinedLower = cells.join(' ').toLowerCase();
    if (
      (joinedLower.includes('problem') || joinedLower.includes('question')) &&
      (joinedLower.includes('link') || joinedLower.includes('url') || joinedLower.includes('difficulty'))
    ) {
      continue;
    }

    let url = '';
    let platform = '';
    let title = '';
    let difficulty = '';
    let number = '';
    let rowTopic = '';
    let numericCandidate = '';

    for (const cell of cells) {
      const lcMatch = cell.match(/https?:\/\/(?:www\.)?leetcode\.com\/problems\/[a-z0-9-]+\/?/i);
      const cfMatch = cell.match(
        /https?:\/\/(?:www\.)?codeforces\.com\/(?:problemset\/problem\/\d+\/[a-z0-9]+|contest\/\d+\/(?:problem\/)?[a-z0-9]+|gym\/\d+\/problem\/[a-z0-9]+|group\/[^/\s]+\/contest\/\d+\/problem\/[a-z0-9]+)/i
      );
      if (lcMatch) {
        url = lcMatch[0];
        platform = 'LeetCode';
        continue;
      }
      if (cfMatch) {
        url = cfMatch[0];
        platform = 'Codeforces';
        continue;
      }
      if (/^(leetcode|lc)$/i.test(cell)) {
        platform = 'LeetCode';
        continue;
      }
      if (/^(codeforces|cf)$/i.test(cell)) {
        platform = 'Codeforces';
        continue;
      }
      if (/^(easy|medium|hard)$/i.test(cell)) {
        difficulty = cell.charAt(0).toUpperCase() + cell.slice(1).toLowerCase();
        continue;
      }
      if (/^\d{3,4}$/.test(cell) && Number(cell) >= 800 && Number(cell) <= 3500) {
        if (!numericCandidate) numericCandidate = cell;
        continue;
      }
      if (/^\d+[A-Z]\d?$/i.test(cell)) {
        number = cell.toUpperCase();
        if (!platform) platform = 'Codeforces';
        continue;
      }
      if (/^#?\d{1,4}$/.test(cell)) {
        if (!number) number = cell.replace(/^#/, '');
        continue;
      }
      if (/^(true|false|yes|no|done|solved|todo|pending|✓|✔|x)$/i.test(cell)) {
        continue;
      }
      if (!/^https?:\/\//i.test(cell) && cell.length >= 2) {
        if (!title) {
          title = cell
            .replace(/^\d+[\.\)\-:]\s*/, '')
            .replace(/\s*[\(\[\{](easy|medium|hard)[\)\]\}]\s*$/i, '')
            .trim();
        } else if (!rowTopic && cell.length <= 45) {
          rowTopic = cell;
        }
      }
    }

    // A bare 800–3500 number is a Codeforces rating when the row is a CF row,
    // otherwise it is the LeetCode problem number. Deferring this decision
    // keeps high-numbered LeetCode problems (e.g. #1873) from becoming ratings.
    if (numericCandidate) {
      if (platform === 'Codeforces') {
        if (!difficulty) difficulty = numericCandidate;
      } else if (!number) {
        number = numericCandidate;
      } else if (!difficulty) {
        difficulty = numericCandidate;
      }
    }

    if (url && !number) {
      if (platform === 'LeetCode') {
        number = leetcodeSlugFromUrl(url)?.match(/^(\d+)-/)?.[1] || '';
      } else if (platform === 'Codeforces') {
        number = codeforcesCodeFrom(url);
      }
    }

    if (!title && url) {
      if (platform === 'LeetCode') {
        const slug = leetcodeSlugFromUrl(url);
        title = titleFromLeetCodeSlug(slug);
      } else if (platform === 'Codeforces') {
        const code = codeforcesCodeFrom(url);
        title = code ? `Codeforces ${code}` : '';
      }
    }

    if (title && (url || platform || difficulty || number)) {
      extracted.push({
        title,
        platform: platform || 'LeetCode',
        topic: rowTopic || currentTopic,
        difficulty,
        number,
        url,
      });
    }
  }

  return extracted;
}

async function extractWithParts(parts, sourceType = 'generic') {
  try {
    const payload = await generateJson(planSchema, parts, {
      temperature: 0.1,
      timeoutMs: 35000,
    });

    if (!payload?.items || !Array.isArray(payload.items)) {
      throw new Error('No problems could be extracted from this source.');
    }

    const normalizedItems = normalizePlanItems(payload.items, {
      source: `${sourceType}-${slugify(payload?.planTitle || 'import')}`,
    });

    if (normalizedItems.length === 0) {
      throw new Error('No valid LeetCode or Codeforces problems found after processing.');
    }

    return {
      name: String(payload?.planTitle || 'Imported Plan').trim(),
      items: normalizedItems,
    };
  } catch (error) {
    console.error(`[Planner] ${sourceType} extraction failed:`, error);
    throw new Error(`Could not extract plan from ${sourceType}: ${error.message}`);
  }
}

export async function extractPlanFromImage(file) {
  const inlineData = await fileToInlineData(file, file.type || 'image/png');
  return extractWithParts(
    [
      {
        text: buildPrompt(
          'SOURCE: SCREENSHOT/PHOTO\n' +
            'This is a screenshot or photo of a DSA problem list, sheet, or roadmap.\n' +
            'Extract every visible problem row with high accuracy, preserving topic headings.'
        ),
      },
      { inlineData },
    ],
    'image'
  );
}

export async function extractPlanFromPdf(file) {
  const inlineData = await fileToInlineData(file, 'application/pdf');
  return extractWithParts(
    [
      {
        text: buildPrompt(
          'SOURCE: PDF DOCUMENT\n' +
            'This is a PDF containing a DSA study plan, problem sheet, or curriculum.\n' +
            'Read across all pages and preserve section groupings as topics.'
        ),
      },
      { inlineData },
    ],
    'pdf'
  );
}

export async function extractPlanFromSpreadsheet(file) {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const blocks = [];
  const deterministicRaw = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows2d = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
    deterministicRaw.push(...parseSpreadsheetRowsDeterministically(rows2d, sheetName));
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (!csv.trim()) continue;
    const rows = csv.split('\n').slice(0, 800).join('\n');
    blocks.push(`### Sheet: ${sheetName}\n${rows}`);
  }

  const deterministicItems = normalizePlanItems(deterministicRaw, {
    source: `sheet-${slugify(file.name || 'import')}`,
  });
  const deterministicResult = {
    name: String(file.name || 'Imported Sheet').replace(/\.(xlsx|xls|csv)$/i, ''),
    items: deterministicItems,
  };

  // Deterministic parsing is authoritative for larger sheets. For very small
  // or unusual sheets, try AI extraction and fall back to whatever we parsed.
  if (deterministicItems.length >= 3) return deterministicResult;
  if (!blocks.length) {
    if (deterministicItems.length > 0) return deterministicResult;
    throw new Error('That spreadsheet looks empty.');
  }

  const text = blocks.join('\n\n').slice(0, 120000);
  try {
    return await extractWithParts(
      [{ text: `${buildPrompt(SPREADSHEET_RULES)}\n\nSpreadsheet content:\n${text}` }],
      'spreadsheet'
    );
  } catch (error) {
    if (deterministicItems.length > 0) return deterministicResult;
    throw error;
  }
}

function htmlToReadableMarkdown(raw) {
  const str = String(raw || '');
  if (!/<[a-z][\s\S]*>/i.test(str)) return str;
  try {
    const doc = new DOMParser().parseFromString(str, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg, nav, footer').forEach((el) => el.remove());
    doc.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const label = (a.textContent || '').trim();
      if (label && href && (href.includes('leetcode.com') || href.includes('codeforces.com'))) {
        a.textContent = `${label} (${href})`;
      }
    });
    return (doc.body?.innerText || doc.body?.textContent || str).replace(/\n{3,}/g, '\n\n');
  } catch {
    return str.replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ');
  }
}

function toGoogleSheetCsvUrls(rawUrl) {
  const value = String(rawUrl || '');
  const gidMatch = value.match(/(?:^|[?&#])gid=(\d+)/i);
  const gid = gidMatch ? gidMatch[1] : '0';

  // Published sheets: /spreadsheets/d/e/{publicId}/pubhtml
  const published = value.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/i);
  if (published) {
    const publicId = published[1];
    return [
      `https://docs.google.com/spreadsheets/d/e/${publicId}/pub?gid=${gid}&single=true&output=csv`,
      `https://docs.google.com/spreadsheets/d/e/${publicId}/pub?output=csv&gid=${gid}`,
    ];
  }

  // Regular shared sheet: /spreadsheets/d/{id}/edit#gid=...
  const match = value.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;
  const sheetId = match[1];
  return [
    `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}`,
  ];
}

export async function fetchReadablePage(url) {
  const target = String(url || '').trim();
  if (!/^https?:\/\//i.test(target)) throw new Error('Enter a full http(s) website URL.');

  const sheetCsvUrls = toGoogleSheetCsvUrls(target);
  if (sheetCsvUrls) {
    for (const csvUrl of sheetCsvUrls) {
      try {
        const res = await fetch(csvUrl);
        if (res.ok) {
          const csv = (await res.text()).replace(/^\uFEFF/, '');
          if (csv && !csv.trim().startsWith('<!DOCTYPE') && csv.trim().length > 15) {
            return csv.slice(0, 120000);
          }
        }
      } catch {}
      try {
        const proxyRes = await fetch(`/api/fetch-tracker?url=${encodeURIComponent(csvUrl)}`, {
          headers: { Accept: 'application/json' },
        });
        if (proxyRes.ok) {
          const data = await proxyRes.json();
          if (data?.ok && data.html && !data.html.trim().startsWith('<!DOCTYPE') && data.html.trim().length > 15) {
            return data.html.slice(0, 120000);
          }
        }
      } catch {}
    }
    throw new Error(
      'Could not read that Google Sheet. Set Share → "Anyone with the link can view", or download as .xlsx/.csv and upload it.'
    );
  }

  try {
    const proxyUrl = `/api/fetch-tracker?url=${encodeURIComponent(target)}`;
    const res = await fetch(proxyUrl, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.html && data.html.trim().length > 100) {
        return htmlToReadableMarkdown(data.html).slice(0, 120000);
      }
    }
  } catch {}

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
      if (text && text.trim().length > 40) return htmlToReadableMarkdown(text).slice(0, 120000);
      lastError = new Error('That page returned no readable text.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Could not read that page.');
}

export async function extractPlanFromUrl(url) {
  const text = await fetchReadablePage(url);

  // If the URL resolved to a CSV/Google Sheet, parse rows deterministically first
  if (toGoogleSheetCsvUrls(url) || (!/<[a-z][\s\S]*>/i.test(text) && text.includes(','))) {
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(text, { type: 'string' });
      const rawItems = [];
      for (const sheetName of wb.SheetNames) {
        const sheet = wb.Sheets[sheetName];
        if (!sheet) continue;
        const rows2d = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
        rawItems.push(...parseSpreadsheetRowsDeterministically(rows2d, sheetName));
      }
      const normalized = normalizePlanItems(rawItems, { source: 'gsheet' });
      if (normalized.length > 0) {
        return {
          name: 'Google Sheet Study Plan',
          items: normalized,
        };
      }
    } catch {}
  }

  return extractWithParts(
    [
      {
        text: `${buildPrompt(
          'The text below is a web page or CSV describing a DSA roadmap / problem sheet. Ignore navigation and marketing copy; extract all roadmap problems grouped by their topic/section headings.'
        )}\n\nPage text:\n${text}`,
      },
    ],
    'url'
  );
}

export async function extractPlanFromText(text, label = 'notes') {
  const clean = String(text || '').trim();
  if (clean.length < 20) throw new Error('Add a bit more text to import.');
  return extractWithParts(
    [
      {
        text: `${buildPrompt('Extract the study plan from the text below.')}\n\nSource (${label}):\n${clean.slice(
          0,
          120000
        )}`,
      },
    ],
    'text'
  );
}