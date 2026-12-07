/**
 * LeetCode-style execution helpers.
 *
 * The Practice Arena runs user code on Wandbox (C++/Python/Java) or in a Web
 * Worker (JavaScript). LeetCode submissions are `class Solution` methods with
 * no entry point, so we generate a hidden driver that:
 *   - parses the example test input (`"Hello"` or `coins = [1,2,5], amount = 11`),
 *   - calls `Solution().method(...)` with the right argument types,
 *   - prints the result in LeetCode literal style (`"hello"`, `[0,1]`, `true`).
 *
 * Standalone programs that already define `int main` / `if __name__` /
 * `public static void main` / `readFileSync` are executed unchanged.
 */

const CPP_STANDARD_HEADERS = [
  '#include <iostream>',
  '#include <vector>',
  '#include <string>',
  '#include <algorithm>',
  '#include <map>',
  '#include <unordered_map>',
  '#include <set>',
  '#include <unordered_set>',
  '#include <queue>',
  '#include <stack>',
  '#include <deque>',
  '#include <cmath>',
  '#include <numeric>',
  '#include <climits>',
  '#include <cstring>',
  '#include <sstream>',
  '#include <iomanip>',
  '#include <functional>',
  '#include <tuple>',
  '#include <bitset>',
  '#include <optional>',
  '#include <utility>',
  '#include <limits>',
  '#include <cstdint>',
  '#include <array>',
  '#include <list>',
  '#include <forward_list>',
  '#include <memory>',
  '#include <cctype>',
  '#include <cstdio>',
  '#include <cstdlib>',
  '#include <ctime>',
  '#include <cassert>',
  '#include <cerrno>',
  '#include <cwchar>',
  '#include <cwctype>',
  '#include <locale>',
  '#include <regex>',
  '#include <random>',
  '#include <chrono>',
  '#include <thread>',
  '#include <mutex>',
  '#include <atomic>',
  '#include <future>',
  '#include <variant>',
  '#include <string_view>',
  '#include <bit>',
  '#include <numbers>',
  '#include <ranges>',
].join('\n');

/** Replace `<bits/stdc++.h>` with explicit headers so Clang fallbacks compile. */
export function shimCppHeaders(code) {
  const src = String(code || '');
  if (!/#\s*include\s*[<"]bits\/stdc\+\+\.h[>"]/.test(src)) return src;
  return src.replace(/#\s*include\s*[<"]bits\/stdc\+\+\.h[>"]/g, CPP_STANDARD_HEADERS);
}

/* ------------------------------------------------------------------ */
/* Small parsing helpers                                              */
/* ------------------------------------------------------------------ */

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripComments(code) {
  return String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/#[^\n]*/g, '');
}

function splitTopLevel(text, delimiter = ',') {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if ('([{<'.includes(ch)) depth += 1;
    else if (')]}>'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === delimiter && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((part) => part.trim()).filter(Boolean);
}

function findTopLevelEquals(text) {
  let depth = 0;
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if ('([{<'.includes(ch)) depth += 1;
    else if (')]}>'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === '=' && depth === 0) {
      const next = text[i + 1];
      const prev = text[i - 1];
      if (next === '=' || prev === '=' || prev === '!' || prev === '<' || prev === '>') continue;
      return i;
    }
  }
  return -1;
}

function extractBraceClassBody(code, className) {
  const src = stripComments(code);
  const re = new RegExp(`class\\s+${escapeRegExp(className)}\\b[^{]*\\{`);
  const match = re.exec(src);
  if (!match) return null;
  let depth = 0;
  let started = false;
  for (let i = match.index; i < src.length; i += 1) {
    if (src[i] === '{') {
      depth += 1;
      started = true;
    } else if (src[i] === '}') {
      depth -= 1;
      if (started && depth === 0) return src.slice(match.index + match[0].length, i);
    }
  }
  return null;
}

function extractPythonClassBody(code, className) {
  const lines = String(code || '').split(/\r?\n/);
  const headerRe = new RegExp(`^\\s*class\\s+${escapeRegExp(className)}\\b`);
  let headerIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (headerRe.test(lines[i])) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex === -1) return null;
  const baseIndent = (lines[headerIndex].match(/^\s*/) || [''])[0].length;
  const body = [];
  for (let i = headerIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) {
      body.push(line);
      continue;
    }
    const indent = (line.match(/^\s*/) || [''])[0].length;
    if (indent <= baseIndent) break;
    body.push(line);
  }
  return body.join('\n');
}

/* ------------------------------------------------------------------ */
/* Test-input parsing                                                 */
/* ------------------------------------------------------------------ */

function parseLiteral(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {}
  const low = text.toLowerCase();
  if (low === 'true') return true;
  if (low === 'false') return false;
  if (low === 'null' || low === 'none') return null;
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }
  return text;
}

/**
 * Parse a LeetCode example `Input` string into an ordered argument list.
 * Handles both `"Hello"` and `coins = [1,2,5], amount = 11` shapes.
 */
export function parseLeetCodeTestInput(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return [];
  if (/^[A-Za-z_]\w*\s*=/.test(text) || /,\s*[A-Za-z_]\w*\s*=/.test(text)) {
    return splitTopLevel(text, ',').map((part) => {
      const eq = findTopLevelEquals(part);
      return parseLiteral(eq === -1 ? part : part.slice(eq + 1));
    });
  }
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) return lines.map(parseLiteral);
  return [parseLiteral(text)];
}

/* ------------------------------------------------------------------ */
/* Type normalisation                                                 */
/* ------------------------------------------------------------------ */

const META_TYPE_MAP = {
  integer: 'int',
  long: 'long',
  double: 'double',
  float: 'double',
  boolean: 'bool',
  string: 'string',
  character: 'char',
  void: 'void',
  'integer[]': 'intArray',
  'integer[][]': 'intMatrix',
  'string[]': 'stringArray',
  'character[]': 'charArray',
  'character[][]': 'charMatrix',
  'double[]': 'doubleArray',
  'boolean[]': 'boolArray',
  ListNode: 'listNode',
  'ListNode[]': 'listNodeArray',
  TreeNode: 'treeNode',
  'TreeNode[]': 'treeNodeArray',
};

function normalizeMetaType(type) {
  const text = String(type || '').trim();
  if (!text) return '';
  return META_TYPE_MAP[text] || META_TYPE_MAP[text.toLowerCase()] || '';
}

function cppType(raw) {
  const text = String(raw || '')
    .replace(/\bconst\b/g, '')
    .replace(/[&*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (/vector\s*<\s*vector\s*<\s*char/.test(text)) return 'charMatrix';
  if (/vector\s*<\s*vector\s*<\s*int/.test(text)) return 'intMatrix';
  if (/vector\s*<\s*vector\s*<\s*string/.test(text)) return 'stringMatrix';
  if (/vector\s*<\s*string/.test(text)) return 'stringArray';
  if (/vector\s*<\s*bool/.test(text)) return 'boolArray';
  if (/vector\s*<\s*double/.test(text)) return 'doubleArray';
  if (/vector\s*<\s*long/.test(text)) return 'longArray';
  if (/vector\s*<\s*ListNode/.test(text)) return 'listNodeArray';
  if (/vector\s*<\s*TreeNode/.test(text)) return 'treeNodeArray';
  if (/vector\s*<\s*int/.test(text)) return 'intArray';
  if (/ListNode/.test(text)) return 'listNode';
  if (/TreeNode/.test(text)) return 'treeNode';
  if (/string/.test(text)) return 'string';
  if (/char/.test(text)) return 'char';
  if (/double|float/.test(text)) return 'double';
  if (/long/.test(text)) return 'long';
  if (/bool/.test(text)) return 'bool';
  if (/void/.test(text)) return 'void';
  if (/int/.test(text)) return 'int';
  return 'unknown';
}

function pyType(raw) {
  const text = String(raw || '').replace(/\s+/g, '');
  if (!text) return 'unknown';
  if (/^None$/i.test(text)) return 'void';
  if (/List\[List\[int\]\]/i.test(text)) return 'intMatrix';
  if (/List\[List\[str\]\]/i.test(text)) return 'stringMatrix';
  if (/List\[List\[bool\]\]/i.test(text)) return 'boolMatrix';
  if (/List\[List\[float\]\]/i.test(text)) return 'doubleMatrix';
  if (/List\[int\]/i.test(text)) return 'intArray';
  if (/List\[str\]/i.test(text)) return 'stringArray';
  if (/List\[float\]/i.test(text)) return 'doubleArray';
  if (/List\[bool\]/i.test(text)) return 'boolArray';
  if (/List\[ListNode\]/i.test(text)) return 'listNodeArray';
  if (/List\[TreeNode\]/i.test(text)) return 'treeNodeArray';
  if (/ListNode/.test(text)) return 'listNode';
  if (/TreeNode/.test(text)) return 'treeNode';
  if (/str/.test(text)) return 'string';
  if (/bool/.test(text)) return 'bool';
  if (/float/.test(text)) return 'double';
  if (/int/.test(text)) return 'int';
  return 'unknown';
}

function javaType(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (/List\s*<\s*List\s*<\s*Integer/.test(text)) return 'intMatrix';
  if (/List\s*<\s*List\s*<\s*String/.test(text)) return 'stringMatrix';
  if (/List\s*<\s*Integer/.test(text)) return 'intArray';
  if (/List\s*<\s*String/.test(text)) return 'stringArray';
  if (/List\s*<\s*ListNode/.test(text)) return 'listNodeArray';
  if (/List\s*<\s*TreeNode/.test(text)) return 'treeNodeArray';
  if (/int\[\]\[\]/.test(text)) return 'intMatrix';
  if (/char\[\]\[\]/.test(text)) return 'charMatrix';
  if (/String\[\]/.test(text)) return 'stringArray';
  if (/int\[\]/.test(text)) return 'intArray';
  if (/long\[\]/.test(text)) return 'longArray';
  if (/double\[\]/.test(text)) return 'doubleArray';
  if (/boolean\[\]/.test(text)) return 'boolArray';
  if (/char\[\]/.test(text)) return 'charArray';
  if (/ListNode/.test(text)) return 'listNode';
  if (/TreeNode/.test(text)) return 'treeNode';
  if (/String/.test(text)) return 'string';
  if (/char/.test(text)) return 'char';
  if (/boolean/.test(text)) return 'bool';
  if (/double|float/.test(text)) return 'double';
  if (/long/.test(text)) return 'long';
  if (/int|Integer/.test(text)) return 'int';
  if (/void/.test(text)) return 'void';
  return 'unknown';
}

/* ------------------------------------------------------------------ */
/* Signature inference                                                */
/* ------------------------------------------------------------------ */

function parseCppParams(raw) {
  return splitTopLevel(raw, ',')
    .map((part) => {
      let text = part.trim();
      if (!text || text === 'void') return null;
      const eq = findTopLevelEquals(text);
      if (eq !== -1) text = text.slice(0, eq).trim();
      const nameMatch = text.match(/([A-Za-z_]\w*)\s*$/);
      const name = nameMatch ? nameMatch[1] : '';
      const typeRaw = name ? text.slice(0, nameMatch.index).trim() : text;
      return { name, type: cppType(typeRaw) };
    })
    .filter((p) => p && p.name);
}

function parseCppSignature(code, preferredName) {
  let body = extractBraceClassBody(code, 'Solution');
  if (!body) body = stripComments(code);
  body = body.replace(/\b(public|private|protected)\s*:/g, '');
  const namePattern = preferredName ? escapeRegExp(preferredName) : '[A-Za-z_]\\w*';
  const re = new RegExp(
    `([A-Za-z_][\\w:<>,\\s*&]*?)\\s+(${namePattern})\\s*\\(([^()]*)\\)\\s*(?:const\\s*)?\\{`,
    'g'
  );
  let match;
  while ((match = re.exec(body))) {
    const returnRaw = match[1].trim();
    const method = match[2];
    if (!returnRaw) continue;
    if (/\b(if|for|while|switch|catch|return|new|delete)\b/.test(returnRaw)) continue;
    return { method, returnType: cppType(returnRaw), params: parseCppParams(match[3]) };
  }
  return null;
}

function parsePythonSignature(code, preferredName) {
  const body = extractPythonClassBody(code, 'Solution') || code;
  const re = /def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*([^:\n]+))?:/g;
  let match;
  while ((match = re.exec(body))) {
    const method = match[1];
    if (method === '__init__') continue;
    if (preferredName && method !== preferredName) continue;
    const params = splitTopLevel(match[2], ',')
      .map((part) => {
        const idx = part.indexOf(':');
        const lhs = idx === -1 ? part : part.slice(0, idx);
        const annotation = idx === -1 ? '' : part.slice(idx + 1);
        const name = lhs.trim().replace(/^\*+/, '').split('=')[0].trim();
        if (!name || name === 'self') return null;
        return { name, type: pyType(annotation) };
      })
      .filter(Boolean);
    return { method, params, returnType: pyType(match[3] || '') };
  }
  return null;
}

function parseJavaParams(raw) {
  return splitTopLevel(raw, ',')
    .map((part) => {
      const text = part.trim().replace(/\bfinal\b/g, '').trim();
      if (!text) return null;
      const nameMatch = text.match(/([A-Za-z_]\w*)\s*$/);
      const name = nameMatch ? nameMatch[1] : '';
      if (!name) return null;
      return { name, type: javaType(text.slice(0, nameMatch.index).trim()) };
    })
    .filter(Boolean);
}

function parseJavaSignature(code, preferredName) {
  let body = extractBraceClassBody(code, 'Solution');
  if (!body) body = stripComments(code);
  const re =
    /(?:public|private|protected)?\s*([A-Za-z_][\w<>\[\],\s]*?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:throws\s+[^{]+)?\{/g;
  let match;
  while ((match = re.exec(body))) {
    const returnRaw = match[1].trim();
    const method = match[2];
    if (!returnRaw || /\bstatic\b/.test(returnRaw)) continue;
    if (preferredName && method !== preferredName) continue;
    if (/\b(if|for|while|switch|catch|return|new)\b/.test(returnRaw)) continue;
    return { method, returnType: javaType(returnRaw), params: parseJavaParams(match[3]) };
  }
  return null;
}

function parseJsParams(raw) {
  return String(raw || '')
    .split(',')
    .map((name) => name.trim().replace(/=.*$/, '').trim())
    .filter(Boolean)
    .map((name) => ({ name, type: 'unknown' }));
}

function parseJsSignature(code, preferredName) {
  const body = extractBraceClassBody(code, 'Solution');
  if (body) {
    const re = /([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;
    let match;
    while ((match = re.exec(body))) {
      const method = match[1];
      if (['if', 'for', 'while', 'switch', 'catch', 'function', 'constructor'].includes(method)) continue;
      if (preferredName && method !== preferredName) continue;
      return { method, params: parseJsParams(match[2]), returnType: 'unknown' };
    }
  }
  const patterns = [
    /(?:var|let|const)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s+)?(?:function\s*)?\(([^)]*)\)/,
    /function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/,
  ];
  for (const re of patterns) {
    const match = code.match(re);
    if (!match) continue;
    if (preferredName && match[1] !== preferredName) continue;
    return { method: match[1], params: parseJsParams(match[2]), returnType: 'unknown' };
  }
  if (preferredName) {
    const re = new RegExp(
      `(?:var|let|const)\\s+${escapeRegExp(preferredName)}\\s*=\\s*(?:async\\s+)?(?:function\\s*)?\\(([^)]*)\\)`
    );
    const match = code.match(re);
    if (match) return { method: preferredName, params: parseJsParams(match[1]), returnType: 'unknown' };
  }
  return null;
}

function parseSignature(code, lang, preferredName) {
  if (lang === 'python3') return parsePythonSignature(code, preferredName);
  if (lang === 'java') return parseJavaSignature(code, preferredName);
  if (lang === 'javascript') return parseJsSignature(code, preferredName);
  return parseCppSignature(code, preferredName);
}

function inferSignature(code, lang, metaData) {
  const preferred = String(metaData?.name || '').trim();
  let parsed = preferred ? parseSignature(code, lang, preferred) : null;
  if (!parsed) parsed = parseSignature(code, lang, null);

  const metaParams = Array.isArray(metaData?.params) ? metaData.params : [];
  const count = Math.max(metaParams.length, parsed?.params?.length || 0);
  const params = [];
  for (let i = 0; i < count; i += 1) {
    const metaParam = metaParams[i];
    const parsedParam = parsed?.params?.[i];
    params.push({
      name: parsedParam?.name || metaParam?.name || `arg${i}`,
      type: normalizeMetaType(metaParam?.type) || parsedParam?.type || 'unknown',
    });
  }

  return {
    method: parsed?.method || preferred || '',
    returnType: normalizeMetaType(metaData?.return?.type) || parsed?.returnType || 'unknown',
    params,
  };
}

/* ------------------------------------------------------------------ */
/* Source detection                                                   */
/* ------------------------------------------------------------------ */

function hasMainEntry(code, lang) {
  const src = stripComments(code);
  if (lang === 'python3') {
    return /if\s+__name__\s*==\s*['"]__main__['"]/.test(src) || /\bdef\s+main\s*\(/.test(src);
  }
  if (lang === 'java') return /\bpublic\s+static\s+void\s+main\s*\(/.test(src);
  if (lang === 'javascript') {
    return /\breadFileSync\s*\(/.test(src) || /\bprocess\.stdin\b/.test(src) || /\brequire\s*\(\s*['"]fs['"]\s*\)/.test(src);
  }
  return /\bint\s+main\s*\(/.test(src);
}

export function isLeetCodeSolutionStyle(code, lang) {
  const src = String(code || '');
  if (hasMainEntry(src, lang)) return false;
  if (/\bclass\s+Solution\b/.test(src)) return true;
  if (lang === 'javascript') {
    return (
      /(?:var|let|const)\s+[A-Za-z_]\w*\s*=\s*(?:async\s+)?(?:function\s*)?\(/.test(src) ||
      /\bfunction\s+[A-Za-z_]\w*\s*\(/.test(src)
    );
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Literal serialisation                                              */
/* ------------------------------------------------------------------ */

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function cppString(value) {
  return `"${String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')}"`;
}

function cppChar(value) {
  const ch = String(value ?? '').charAt(0);
  if (ch === '\\') return "'\\\\'";
  if (ch === "'") return "'\\''";
  if (ch === '\n') return "'\\n'";
  if (ch === '\t') return "'\\t'";
  return `'${ch}'`;
}

function cppNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : '0';
}

function cppLiteral(value, type) {
  switch (type) {
    case 'long':
      return `${cppNumber(value)}LL`;
    case 'double':
      return cppNumber(value);
    case 'bool':
      return value ? 'true' : 'false';
    case 'char':
      return cppChar(value);
    case 'string':
      return cppString(value);
    case 'intArray':
      return `vector<int>{${asArray(value).map(cppNumber).join(',')}}`;
    case 'longArray':
      return `vector<long long>{${asArray(value).map(cppNumber).join(',')}}`;
    case 'doubleArray':
      return `vector<double>{${asArray(value).map(cppNumber).join(',')}}`;
    case 'boolArray':
      return `vector<bool>{${asArray(value).map((v) => (v ? 'true' : 'false')).join(',')}}`;
    case 'stringArray':
      return `vector<string>{${asArray(value).map(cppString).join(',')}}`;
    case 'charArray':
      return `vector<char>{${asArray(value).map(cppChar).join(',')}}`;
    case 'intMatrix':
      return `vector<vector<int>>{${asArray(value)
        .map((row) => `{${asArray(row).map(cppNumber).join(',')}}`)
        .join(',')}}`;
    case 'charMatrix':
      return `vector<vector<char>>{${asArray(value)
        .map((row) => `{${asArray(row).map(cppChar).join(',')}}`)
        .join(',')}}`;
    case 'stringMatrix':
      return `vector<vector<string>>{${asArray(value)
        .map((row) => `{${asArray(row).map(cppString).join(',')}}`)
        .join(',')}}`;
    case 'listNode':
      return `__makeList({${asArray(value).map(cppNumber).join(',')}})`;
    case 'treeNode':
      return `__makeTree({${asArray(value)
        .map((v) => (v === null || v === undefined ? 'nullopt' : cppNumber(v)))
        .join(',')}})`;
    case 'listNodeArray':
      return `vector<ListNode*>{${asArray(value)
        .map((v) => `__makeList({${asArray(v).map(cppNumber).join(',')}})`)
        .join(',')}}`;
    case 'treeNodeArray':
      return `vector<TreeNode*>{${asArray(value)
        .map(
          (v) =>
            `__makeTree({${asArray(v)
              .map((x) => (x === null || x === undefined ? 'nullopt' : cppNumber(x)))
              .join(',')}})`
        )
        .join(',')}}`;
    case 'int':
    default:
      if (Array.isArray(value)) return cppLiteral(value, 'intArray');
      if (typeof value === 'string') return cppString(value);
      if (typeof value === 'boolean') return value ? 'true' : 'false';
      return cppNumber(value);
  }
}

function cppDeclaration(type, name, value) {
  switch (type) {
    case 'long':
      return `long long ${name} = ${cppLiteral(value, type)};`;
    case 'double':
      return `double ${name} = ${cppLiteral(value, type)};`;
    case 'bool':
      return `bool ${name} = ${cppLiteral(value, type)};`;
    case 'char':
      return `char ${name} = ${cppLiteral(value, type)};`;
    case 'string':
      return `string ${name} = ${cppLiteral(value, type)};`;
    case 'intArray':
    case 'longArray':
    case 'doubleArray':
    case 'boolArray':
    case 'stringArray':
    case 'charArray':
    case 'intMatrix':
    case 'charMatrix':
    case 'stringMatrix':
    case 'listNodeArray':
    case 'treeNodeArray':
      return `auto ${name} = ${cppLiteral(value, type)};`;
    case 'listNode':
      return `ListNode* ${name} = ${cppLiteral(value, type)};`;
    case 'treeNode':
      return `TreeNode* ${name} = ${cppLiteral(value, type)};`;
    case 'int':
    default:
      if (Array.isArray(value)) return `auto ${name} = ${cppLiteral(value, 'intArray')};`;
      if (typeof value === 'string') return `string ${name} = ${cppLiteral(value, 'string')};`;
      if (typeof value === 'boolean') return `bool ${name} = ${cppLiteral(value, 'bool')};`;
      return `int ${name} = ${cppLiteral(value, 'int')};`;
  }
}

function pyValue(value) {
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '0';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(pyValue).join(',')}]`;
  return 'None';
}

function pyArg(value, type) {
  if (type === 'listNode') return `__make_list(${pyValue(asArray(value))})`;
  if (type === 'treeNode') return `__make_tree(${pyValue(asArray(value))})`;
  if (type === 'listNodeArray') return `[__make_list(${pyValue(asArray(v))}) for v in ${pyValue(asArray(value))}]`;
  if (type === 'treeNodeArray') return `[__make_tree(${pyValue(asArray(v))}) for v in ${pyValue(asArray(value))}]`;
  return pyValue(value);
}

function javaString(value) {
  return `"${String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')}"`;
}

function javaChar(value) {
  const ch = String(value ?? '').charAt(0);
  if (ch === '\\') return "'\\\\'";
  if (ch === "'") return "'\\''";
  if (ch === '\n') return "'\\n'";
  if (ch === '\t') return "'\\t'";
  return `'${ch}'`;
}

function javaNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : '0';
}

function javaLiteral(value, type) {
  switch (type) {
    case 'long':
      return `${javaNumber(value)}L`;
    case 'double':
      return javaNumber(value);
    case 'bool':
      return value ? 'true' : 'false';
    case 'char':
      return javaChar(value);
    case 'string':
      return javaString(value);
    case 'intArray':
      return `new int[]{${asArray(value).map(javaNumber).join(',')}}`;
    case 'longArray':
      return `new long[]{${asArray(value).map(javaNumber).join(',')}}`;
    case 'doubleArray':
      return `new double[]{${asArray(value).map(javaNumber).join(',')}}`;
    case 'boolArray':
      return `new boolean[]{${asArray(value).map((v) => (v ? 'true' : 'false')).join(',')}}`;
    case 'stringArray':
      return `new String[]{${asArray(value).map(javaString).join(',')}}`;
    case 'charArray':
      return `new char[]{${asArray(value).map(javaChar).join(',')}}`;
    case 'intMatrix':
      return `new int[][]{${asArray(value)
        .map((row) => `{${asArray(row).map(javaNumber).join(',')}}`)
        .join(',')}}`;
    case 'charMatrix':
      return `new char[][]{${asArray(value)
        .map((row) => `{${asArray(row).map(javaChar).join(',')}}`)
        .join(',')}}`;
    case 'stringMatrix':
      return `new String[][]{${asArray(value)
        .map((row) => `{${asArray(row).map(javaString).join(',')}}`)
        .join(',')}}`;
    case 'listNode':
      return `__makeList(new int[]{${asArray(value).map(javaNumber).join(',')}})`;
    case 'treeNode':
      return `__makeTree(new Integer[]{${asArray(value)
        .map((v) => (v === null || v === undefined ? 'null' : javaNumber(v)))
        .join(',')}})`;
    case 'listNodeArray':
      return `new ListNode[]{${asArray(value)
        .map((v) => `__makeList(new int[]{${asArray(v).map(javaNumber).join(',')}})`)
        .join(',')}}`;
    case 'treeNodeArray':
      return `new TreeNode[]{${asArray(value)
        .map(
          (v) =>
            `__makeTree(new Integer[]{${asArray(v)
              .map((x) => (x === null || x === undefined ? 'null' : javaNumber(x)))
              .join(',')}})`
        )
        .join(',')}}`;
    case 'int':
    default:
      if (Array.isArray(value)) return javaLiteral(value, 'intArray');
      if (typeof value === 'string') return javaString(value);
      if (typeof value === 'boolean') return value ? 'true' : 'false';
      return javaNumber(value);
  }
}

function javaDeclaration(type, name, value) {
  switch (type) {
    case 'int':
      return `int ${name} = ${javaLiteral(value, 'int')};`;
    case 'long':
      return `long ${name} = ${javaLiteral(value, 'long')};`;
    case 'double':
      return `double ${name} = ${javaLiteral(value, 'double')};`;
    case 'bool':
      return `boolean ${name} = ${javaLiteral(value, 'bool')};`;
    case 'char':
      return `char ${name} = ${javaLiteral(value, 'char')};`;
    case 'string':
      return `String ${name} = ${javaLiteral(value, 'string')};`;
    case 'intArray':
      return `int[] ${name} = ${javaLiteral(value, 'intArray')};`;
    case 'longArray':
      return `long[] ${name} = ${javaLiteral(value, 'longArray')};`;
    case 'doubleArray':
      return `double[] ${name} = ${javaLiteral(value, 'doubleArray')};`;
    case 'boolArray':
      return `boolean[] ${name} = ${javaLiteral(value, 'boolArray')};`;
    case 'stringArray':
      return `String[] ${name} = ${javaLiteral(value, 'stringArray')};`;
    case 'charArray':
      return `char[] ${name} = ${javaLiteral(value, 'charArray')};`;
    case 'intMatrix':
      return `int[][] ${name} = ${javaLiteral(value, 'intMatrix')};`;
    case 'charMatrix':
      return `char[][] ${name} = ${javaLiteral(value, 'charMatrix')};`;
    case 'stringMatrix':
      return `String[][] ${name} = ${javaLiteral(value, 'stringMatrix')};`;
    case 'listNode':
      return `ListNode ${name} = ${javaLiteral(value, 'listNode')};`;
    case 'treeNode':
      return `TreeNode ${name} = ${javaLiteral(value, 'treeNode')};`;
    case 'listNodeArray':
      return `ListNode[] ${name} = ${javaLiteral(value, 'listNodeArray')};`;
    case 'treeNodeArray':
      return `TreeNode[] ${name} = ${javaLiteral(value, 'treeNodeArray')};`;
    default:
      if (Array.isArray(value)) return `int[] ${name} = ${javaLiteral(value, 'intArray')};`;
      if (typeof value === 'string') return `String ${name} = ${javaLiteral(value, 'string')};`;
      if (typeof value === 'boolean') return `boolean ${name} = ${javaLiteral(value, 'bool')};`;
      return `int ${name} = ${javaLiteral(value, 'int')};`;
  }
}

function jsLiteral(value, type) {
  if (type === 'listNode') return `__makeList(${JSON.stringify(asArray(value))})`;
  if (type === 'treeNode') return `__makeTree(${JSON.stringify(asArray(value))})`;
  if (type === 'listNodeArray') return `[${asArray(value).map((v) => `__makeList(${JSON.stringify(asArray(v))})`).join(',')}]`;
  if (type === 'treeNodeArray') return `[${asArray(value).map((v) => `__makeTree(${JSON.stringify(asArray(v))})`).join(',')}]`;
  return JSON.stringify(value === undefined ? null : value);
}

/* ------------------------------------------------------------------ */
/* Harness builders                                                   */
/* ------------------------------------------------------------------ */

const CPP_LIST_NODE_DEF = `struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *next) : val(x), next(next) {}
};`;

const CPP_TREE_NODE_DEF = `struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};`;

const CPP_LIST_HELPERS = `ListNode* __makeList(const vector<int>& vals) {
    ListNode dummy(0);
    ListNode* tail = &dummy;
    for (int v : vals) { tail->next = new ListNode(v); tail = tail->next; }
    return dummy.next;
}
vector<int> __listToVec(ListNode* head) {
    vector<int> out;
    while (head) { out.push_back(head->val); head = head->next; }
    return out;
}`;

const CPP_TREE_HELPERS = `TreeNode* __makeTree(const vector<optional<int>>& vals) {
    if (vals.empty() || !vals[0]) return nullptr;
    TreeNode* root = new TreeNode(*vals[0]);
    queue<TreeNode*> q;
    q.push(root);
    size_t i = 1;
    while (!q.empty() && i < vals.size()) {
        TreeNode* cur = q.front(); q.pop();
        if (i < vals.size()) { if (vals[i]) { cur->left = new TreeNode(*vals[i]); q.push(cur->left); } i++; }
        if (i < vals.size()) { if (vals[i]) { cur->right = new TreeNode(*vals[i]); q.push(cur->right); } i++; }
    }
    return root;
}
vector<optional<int>> __treeToVec(TreeNode* root) {
    vector<optional<int>> out;
    if (!root) return out;
    queue<TreeNode*> q;
    q.push(root);
    while (!q.empty()) {
        TreeNode* node = q.front(); q.pop();
        if (node) { out.push_back(node->val); q.push(node->left); q.push(node->right); }
        else out.push_back(nullopt);
    }
    while (!out.empty() && !out.back()) out.pop_back();
    return out;
}`;

const CPP_PRINT_HELPERS = `void __print(int v) { cout << v; }
void __print(long long v) { cout << v; }
void __print(double v) { cout << setprecision(15) << v; }
void __print(bool v) { cout << (v ? "true" : "false"); }
void __print(char v) { cout << '"' << v << '"'; }
void __print(const string& v) {
    cout << '"';
    for (char c : v) { if (c == '"' || c == '\\\\') cout << '\\\\'; cout << c; }
    cout << '"';
}
template <class T> void __print(const optional<T>& v) { if (v) __print(*v); else cout << "null"; }
template <class T> void __print(const vector<T>& v) {
    cout << '[';
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ','; __print(v[i]); }
    cout << ']';
}
void __print(const vector<bool>& v) {
    cout << '[';
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ','; cout << (v[i] ? "true" : "false"); }
    cout << ']';
}`;

const CPP_LIST_PRINT_HELPERS = `void __print(ListNode* head) { __print(__listToVec(head)); }`;

const CPP_TREE_PRINT_HELPERS = `void __print(TreeNode* root) { __print(__treeToVec(root)); }`;

function buildCppHarness(userCode, signature, args) {
  const needsListNode =
    signature.params.some((p) => /listNode/.test(p.type)) || /listNode/.test(signature.returnType);
  const needsTreeNode =
    signature.params.some((p) => /treeNode/.test(p.type)) || /treeNode/.test(signature.returnType);
  const stripped = stripComments(userCode);
  const definitions = [];
  if (needsListNode && !/\b(struct|class)\s+ListNode\b/.test(stripped)) definitions.push(CPP_LIST_NODE_DEF);
  if (needsTreeNode && !/\b(struct|class)\s+TreeNode\b/.test(stripped)) definitions.push(CPP_TREE_NODE_DEF);

  const helpers = [];
  if (needsListNode) helpers.push(CPP_LIST_HELPERS);
  if (needsTreeNode) helpers.push(CPP_TREE_HELPERS);
  helpers.push(CPP_PRINT_HELPERS);
  if (needsListNode) helpers.push(CPP_LIST_PRINT_HELPERS);
  if (needsTreeNode) helpers.push(CPP_TREE_PRINT_HELPERS);

  const declarations = signature.params
    .map((param, index) => `    ${cppDeclaration(param.type, `arg${index}`, args[index])}`)
    .join('\n');
  const callArgs = signature.params.map((_, index) => `arg${index}`).join(', ');

  let output = '';
  if (signature.returnType === 'void') {
    const arrayIndex = signature.params.findIndex((p) => /Array|Matrix/.test(p.type));
    output =
      `    sol.${signature.method}(${callArgs});` +
      (arrayIndex !== -1 ? `\n    __print(arg${arrayIndex}); cout << endl;` : '');
  } else if (signature.returnType === 'listNode') {
    output = `    auto __res = sol.${signature.method}(${callArgs}); __print(__listToVec(__res)); cout << endl;`;
  } else if (signature.returnType === 'treeNode') {
    output = `    auto __res = sol.${signature.method}(${callArgs}); __print(__treeToVec(__res)); cout << endl;`;
  } else {
    output = `    auto __res = sol.${signature.method}(${callArgs}); __print(__res); cout << endl;`;
  }

  return `#include <bits/stdc++.h>
using namespace std;

${definitions.join('\n\n')}

${userCode}

${helpers.join('\n\n')}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    Solution sol;
${declarations}
${output}
    return 0;
}
`;
}

const PY_LIST_NODE_DEF = `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next`;

const PY_TREE_NODE_DEF = `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right`;

const PY_HELPERS = `def __make_list(vals):
    head = None
    for v in reversed(vals or []):
        head = ListNode(v, head)
    return head

def __list_to_list(head):
    out = []
    seen = set()
    while head is not None and id(head) not in seen:
        seen.add(id(head))
        out.append(head.val)
        head = head.next
    return out

def __make_tree(vals):
    if not vals or vals[0] is None:
        return None
    root = TreeNode(vals[0])
    q = [root]
    i = 1
    while q and i < len(vals):
        cur = q.pop(0)
        if i < len(vals):
            if vals[i] is not None:
                cur.left = TreeNode(vals[i])
                q.append(cur.left)
            i += 1
        if i < len(vals):
            if vals[i] is not None:
                cur.right = TreeNode(vals[i])
                q.append(cur.right)
            i += 1
    return root

def __tree_to_list(root):
    if root is None:
        return []
    out = []
    q = [root]
    while q:
        node = q.pop(0)
        if node is None:
            out.append(None)
        else:
            out.append(node.val)
            q.append(node.left)
            q.append(node.right)
    while out and out[-1] is None:
        out.pop()
    return out

def __fmt(v):
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if v is None:
        return 'null'
    if isinstance(v, str):
        return json.dumps(v)
    if isinstance(v, (list, tuple)):
        return '[' + ','.join(__fmt(x) for x in v) + ']'
    if isinstance(v, float):
        return repr(v)
    return str(v)`;

function buildPythonHarness(userCode, signature, args) {
  const needsListNode =
    signature.params.some((p) => /listNode/.test(p.type)) || /listNode/.test(signature.returnType);
  const needsTreeNode =
    signature.params.some((p) => /treeNode/.test(p.type)) || /treeNode/.test(signature.returnType);
  const stripped = stripComments(userCode);
  const definitions = [];
  if (needsListNode && !/\bclass\s+ListNode\b/.test(stripped)) definitions.push(PY_LIST_NODE_DEF);
  if (needsTreeNode && !/\bclass\s+TreeNode\b/.test(stripped)) definitions.push(PY_TREE_NODE_DEF);

  const argList = signature.params.map((param, index) => pyArg(args[index], param.type)).join(', ');
  let callLine;
  let output;
  if (signature.returnType === 'void') {
    callLine = `    sol.${signature.method}(*args)`;
    const arrayIndex = signature.params.findIndex((p) => /Array|Matrix/.test(p.type));
    output = arrayIndex === -1 ? '    pass' : `    print(__fmt(arg${arrayIndex}))`;
  } else if (signature.returnType === 'listNode') {
    callLine = `    __res = sol.${signature.method}(*args)`;
    output = `    print(__fmt(__list_to_list(__res)))`;
  } else if (signature.returnType === 'treeNode') {
    callLine = `    __res = sol.${signature.method}(*args)`;
    output = `    print(__fmt(__tree_to_list(__res)))`;
  } else {
    callLine = `    __res = sol.${signature.method}(*args)`;
    output = `    print(__fmt(__res))`;
  }

  return `import json
from typing import *

${definitions.join('\n\n')}

${userCode}

${PY_HELPERS}

def __main():
    args = [${argList}]
${signature.params.map((_, index) => `    arg${index} = args[${index}]`).join('\n')}
    sol = Solution()
${callLine}
${output}

if __name__ == "__main__":
    __main()
`;
}

const JAVA_LIST_NODE_DEF = `class ListNode {
    int val;
    ListNode next;
    ListNode() {}
    ListNode(int val) { this.val = val; }
    ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}`;

const JAVA_TREE_NODE_DEF = `class TreeNode {
    int val;
    TreeNode left;
    TreeNode right;
    TreeNode() {}
    TreeNode(int val) { this.val = val; }
    TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
}`;

const JAVA_LIST_HELPERS = `    static ListNode __makeList(int[] vals) {
        ListNode dummy = new ListNode(0);
        ListNode tail = dummy;
        for (int v : vals) { tail.next = new ListNode(v); tail = tail.next; }
        return dummy.next;
    }

    static List<Integer> __listToList(ListNode head) {
        List<Integer> out = new ArrayList<>();
        Set<ListNode> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        while (head != null && seen.add(head)) { out.add(head.val); head = head.next; }
        return out;
    }`;

const JAVA_TREE_HELPERS = `    static TreeNode __makeTree(Integer[] vals) {
        if (vals.length == 0 || vals[0] == null) return null;
        TreeNode root = new TreeNode(vals[0]);
        Deque<TreeNode> q = new ArrayDeque<>();
        q.add(root);
        int i = 1;
        while (!q.isEmpty() && i < vals.length) {
            TreeNode cur = q.poll();
            if (i < vals.length) {
                if (vals[i] != null) { cur.left = new TreeNode(vals[i]); q.add(cur.left); }
                i++;
            }
            if (i < vals.length) {
                if (vals[i] != null) { cur.right = new TreeNode(vals[i]); q.add(cur.right); }
                i++;
            }
        }
        return root;
    }

    static List<Integer> __treeToList(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        if (root == null) return out;
        Deque<TreeNode> q = new LinkedList<>();
        q.add(root);
        while (!q.isEmpty()) {
            TreeNode node = q.poll();
            if (node == null) {
                out.add(null);
            } else {
                out.add(node.val);
                q.add(node.left);
                q.add(node.right);
            }
        }
        while (!out.isEmpty() && out.get(out.size() - 1) == null) out.remove(out.size() - 1);
        return out;
    }`;

const JAVA_HELPERS = `    static String __quote(String s) {
        StringBuilder b = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\\\') b.append('\\\\').append(c);
            else if (c == '\\n') b.append("\\\\n");
            else if (c == '\\r') b.append("\\\\r");
            else if (c == '\\t') b.append("\\\\t");
            else b.append(c);
        }
        return b.append("\\"").toString();
    }

    static String __fmt(Object v) {
        if (v == null) return "null";
        if (v instanceof Boolean) return ((Boolean) v) ? "true" : "false";
        if (v instanceof String || v instanceof Character) return __quote(String.valueOf(v));
        if (v instanceof Double || v instanceof Float) return String.valueOf(v);
        if (v instanceof int[]) {
            int[] a = (int[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); }
            return b.append(']').toString();
        }
        if (v instanceof long[]) {
            long[] a = (long[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); }
            return b.append(']').toString();
        }
        if (v instanceof double[]) {
            double[] a = (double[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); }
            return b.append(']').toString();
        }
        if (v instanceof boolean[]) {
            boolean[] a = (boolean[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i] ? "true" : "false"); }
            return b.append(']').toString();
        }
        if (v instanceof char[]) {
            char[] a = (char[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(__quote(String.valueOf(a[i]))); }
            return b.append(']').toString();
        }
        if (v instanceof Object[]) {
            Object[] a = (Object[]) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(__fmt(a[i])); }
            return b.append(']').toString();
        }
        if (v instanceof List) {
            List<?> a = (List<?>) v;
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < a.size(); i++) { if (i > 0) b.append(','); b.append(__fmt(a.get(i))); }
            return b.append(']').toString();
        }
        return String.valueOf(v);
    }`;

function buildJavaHarness(userCode, signature, args) {
  const needsListNode =
    signature.params.some((p) => /listNode/.test(p.type)) || /listNode/.test(signature.returnType);
  const needsTreeNode =
    signature.params.some((p) => /treeNode/.test(p.type)) || /treeNode/.test(signature.returnType);
  const stripped = stripComments(userCode);
  const definitions = [];
  if (needsListNode && !/\bclass\s+ListNode\b/.test(stripped)) definitions.push(JAVA_LIST_NODE_DEF);
  if (needsTreeNode && !/\bclass\s+TreeNode\b/.test(stripped)) definitions.push(JAVA_TREE_NODE_DEF);

  const helpers = [];
  if (needsListNode) helpers.push(JAVA_LIST_HELPERS);
  if (needsTreeNode) helpers.push(JAVA_TREE_HELPERS);
  helpers.push(JAVA_HELPERS);

  const declarations = signature.params
    .map((param, index) => `        ${javaDeclaration(param.type, `arg${index}`, args[index])}`)
    .join('\n');
  const callArgs = signature.params.map((_, index) => `arg${index}`).join(', ');

  let output = '';
  if (signature.returnType === 'void') {
    const arrayIndex = signature.params.findIndex((p) => /Array|Matrix/.test(p.type));
    output =
      `        sol.${signature.method}(${callArgs});` +
      (arrayIndex !== -1 ? `\n        System.out.println(__fmt(arg${arrayIndex}));` : '');
  } else if (signature.returnType === 'listNode') {
    output = `        ListNode __res = sol.${signature.method}(${callArgs});\n        System.out.println(__fmt(__listToList(__res)));`;
  } else if (signature.returnType === 'treeNode') {
    output = `        TreeNode __res = sol.${signature.method}(${callArgs});\n        System.out.println(__fmt(__treeToList(__res)));`;
  } else {
    output = `        Object __res = sol.${signature.method}(${callArgs});\n        System.out.println(__fmt(__res));`;
  }

  return `import java.util.*;

${definitions.join('\n\n')}

${userCode}

class Main {
${helpers.join('\n\n')}

    public static void main(String[] args) {
        Solution sol = new Solution();
${declarations}
${output}
    }
}
`;
}

const JS_HELPERS = `function __makeList(vals) {
  if (!vals || !vals.length) return null;
  let head = null;
  let tail = null;
  for (const v of vals) {
    const node = { val: v, next: null };
    if (!head) head = node;
    else tail.next = node;
    tail = node;
  }
  return head;
}
function __listToArray(head) {
  const out = [];
  const seen = new Set();
  while (head && !seen.has(head)) {
    seen.add(head);
    out.push(head.val);
    head = head.next;
  }
  return out;
}
function __makeTree(vals) {
  if (!vals || !vals.length || vals[0] === null || vals[0] === undefined) return null;
  const root = { val: vals[0], left: null, right: null };
  const q = [root];
  let i = 1;
  while (q.length && i < vals.length) {
    const cur = q.shift();
    if (i < vals.length) {
      if (vals[i] !== null && vals[i] !== undefined) { cur.left = { val: vals[i], left: null, right: null }; q.push(cur.left); }
      i += 1;
    }
    if (i < vals.length) {
      if (vals[i] !== null && vals[i] !== undefined) { cur.right = { val: vals[i], left: null, right: null }; q.push(cur.right); }
      i += 1;
    }
  }
  return root;
}
function __treeToArray(root) {
  if (!root) return [];
  const out = [];
  const q = [root];
  while (q.length) {
    const node = q.shift();
    if (!node) { out.push(null); continue; }
    out.push(node.val);
    q.push(node.left);
    q.push(node.right);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}
function __formatResult(v) {
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v;
  if (typeof v === 'object' && 'val' in v) {
    if ('next' in v) return __listToArray(v);
    if ('left' in v || 'right' in v) return __treeToArray(v);
  }
  return v;
}`;

function buildJsHarness(userCode, signature, args) {
  const argList = signature.params.map((param, index) => jsLiteral(args[index], param.type)).join(', ');
  const usesClass = /\bclass\s+Solution\b/.test(userCode);
  const call = usesClass
    ? `new Solution().${signature.method}(${argList})`
    : `${signature.method}(${argList})`;
  return `${userCode}

${JS_HELPERS}

const __args = [${argList}];
let __result = ${call};
if (__result === undefined) {
  __result = __args.find((a) => Array.isArray(a));
}
console.log(JSON.stringify(__formatResult(__result)));
`;
}

/* ------------------------------------------------------------------ */
/* Public API                                                         */
/* ------------------------------------------------------------------ */

/**
 * Prepare a runnable source for one test case.
 *
 * @returns {{ source: string, stdin: string, harness: boolean }}
 */
export function prepareExecution({ platform, lang, userCode, metaData, testInput }) {
  const code = String(userCode || '');
  const solutionStyle = platform === 'LeetCode' && isLeetCodeSolutionStyle(code, lang);

  if (!solutionStyle) {
    return {
      source: lang === 'cpp' ? shimCppHeaders(code) : code,
      stdin: testInput || '',
      harness: false,
    };
  }

  const signature = inferSignature(code, lang, metaData);
  if (!signature.method) {
    return {
      source: lang === 'cpp' ? shimCppHeaders(code) : code,
      stdin: testInput || '',
      harness: false,
    };
  }

  const args = parseLeetCodeTestInput(testInput);
  let source;
  if (lang === 'python3') source = buildPythonHarness(code, signature, args);
  else if (lang === 'java') source = buildJavaHarness(code, signature, args);
  else if (lang === 'javascript') source = buildJsHarness(code, signature, args);
  else source = buildCppHarness(code, signature, args);

  return {
    source: lang === 'cpp' ? shimCppHeaders(source) : source,
    stdin: '',
    harness: true,
  };
}

/**
 * Normalise runner output before comparison:
 *  - CRLF -> LF, trim trailing spaces on every line and surrounding blank lines,
 *  - strip a single pair of wrapping quotes plus escaped quote/newline sequences,
 *  - ignore quote characters entirely for the compact comparison.
 */
function normalizeOutputForCompare(value) {
  const raw = String(value ?? '').replace(/\r\n?/g, '\n');
  const trimmed = raw
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '')
    .trim();

  let unquoted = trimmed;
  if (
    (unquoted.startsWith('"') && unquoted.endsWith('"') && unquoted.length >= 2) ||
    (unquoted.startsWith("'") && unquoted.endsWith("'") && unquoted.length >= 2)
  ) {
    unquoted = unquoted
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .trim();
  }

  return { text: trimmed, unquoted };
}

/** Compare two outputs, tolerating whitespace, wrapping quotes and float formatting. */
export function outputsMatch(expected, actual) {
  const left = normalizeOutputForCompare(expected);
  const right = normalizeOutputForCompare(actual);
  if (!left.text) return true;
  if (left.text === right.text) return true;
  if (left.unquoted === right.unquoted) return true;

  const compactLeft = left.unquoted.replace(/["']/g, '').replace(/\s+/g, '');
  const compactRight = right.unquoted.replace(/["']/g, '').replace(/\s+/g, '');
  if (compactLeft === compactRight) return true;

  const leftNum = Number(compactLeft);
  const rightNum = Number(compactRight);
  if (Number.isFinite(leftNum) && Number.isFinite(rightNum)) {
    return Math.abs(leftNum - rightNum) <= 1e-6 * Math.max(1, Math.abs(leftNum));
  }
  return false;
}
