import React, { useEffect, useMemo, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  FileText,
  Flame,
  Play,
  RotateCcw,
  Save,
  Terminal,
  XCircle,
} from 'lucide-react';
import { getLocalDateStr, getSafeProblemUrl } from '../utils/analytics';
import { outputsMatch, prepareExecution } from '../utils/codeRunner';

const EXTENSION_ID = import.meta.env.VITE_ALGOLOG_EXT_ID || 'hmmbkhmeglpefdnpkohplakjgonpdagc';

const FALLBACK_TEMPLATES = {
  cpp: `class Solution {\npublic:\n    // Write your solution function here\n    \n};`,
  python3: `class Solution:\n    # Write your solution method here\n    pass`,
  java: `class Solution {\n    // Write your solution method here\n    \n}`,
  javascript: `/**\n * Write your solution function here\n */\nvar solve = function() {\n    \n};`,
};

const CF_TEMPLATES = {
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}`,
  python3: `import sys\ninput = sys.stdin.readline\n\ndef solve():\n    pass\n\nif __name__ == "__main__":\n    solve()`,
  java: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        \n    }\n}`,
  javascript: `const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);\n`,
};

const WANDBOX_COMPILERS = {
  cpp: { compiler: 'gcc-head', options: 'gnu++20' },
  python3: { compiler: 'cpython-head', options: '' },
  java: { compiler: 'openjdk-jdk-22+36', options: '' },
};

async function requestLocalRunner({ lang, code, stdin }) {
  try {
    const res = await fetch('/api/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, code, stdin }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && data?.available) {
      return { res: { ok: true, status: 200 }, data };
    }
    return null;
  } catch {
    return null;
  }
}

async function requestWandbox(payload, attempts = 3) {
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const res = await fetch('https://wandbox.org/api/compile.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      const retryable =
        res.status >= 500 ||
        Number(data?.status) === 126 ||
        /Resource temporarily unavailable|OCI runtime|temporarily unavailable/i.test(
          `${data?.compiler_error || ''} ${data?.program_error || ''} ${data?.error || ''}`
        );
      if (!retryable) return { res, data };
      lastError = new Error(
        data?.error || data?.compiler_error || data?.program_error || `Runner error (HTTP ${res.status})`
      );
    } catch (err) {
      lastError = err;
    }
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError || new Error('Runner unavailable');
}

function localResultNeedsRemoteFallback(data) {
  if (!data) return true;
  const compilerError = String(data.compiler_error || '');
  const programError = String(data.program_error || '');
  return (
    data.available === false ||
    /Time Limit Exceeded|timed out|ENOENT|not recognized|local runner/i.test(
      `${compilerError} ${programError}`
    )
  );
}

function runJavaScriptInWorker(source, stdinText, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const workerCode = `
      self.onmessage = function(e) {
        const { code, stdin } = e.data;
        const logs = [];
        const errs = [];
        const console = {
          log: (...args) => logs.push(args.map((a) => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
          error: (...args) => errs.push(args.map((a) => String(a)).join(' ')),
          warn: (...args) => logs.push(args.map((a) => String(a)).join(' ')),
        };
        const require = (mod) => {
          if (mod === 'fs') {
            return { readFileSync: () => stdin };
          }
          throw new Error('Module not supported in browser runner: ' + mod);
        };
        try {
          const fn = new Function('console', 'require', code);
          fn(console, require);
          self.postMessage({ ok: true, stdout: logs.join('\\n'), stderr: errs.join('\\n') });
        } catch (err) {
          self.postMessage({ ok: false, stdout: logs.join('\\n'), stderr: err?.stack || err?.message || String(err) });
        }
      };
    `;
    const blobUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
    const worker = new Worker(blobUrl);
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({ ok: false, stdout: '', stderr: 'Time Limit Exceeded (4s)' });
    }, timeoutMs);
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = (e) => finish({ ok: false, stdout: '', stderr: e.message || 'Worker execution error' });
    worker.postMessage({ code: source, stdin: stdinText || '' });
  });
}

function sendExtensionMessage(payload) {
  return new Promise((resolve) => {
    if (
      !window.chrome?.runtime?.sendMessage ||
      !EXTENSION_ID ||
      EXTENSION_ID === 'YOUR_COPIED_EXTENSION_ID'
    ) {
      resolve(null);
      return;
    }
    try {
      window.chrome.runtime.sendMessage(EXTENSION_ID, payload, (response) => {
        if (window.chrome.runtime.lastError || !response?.ok) resolve(null);
        else resolve(response);
      });
    } catch {
      resolve(null);
    }
  });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanCodeforcesMath(html) {
  return html.replace(/\$\$\$([\s\S]*?)\$\$\$/g, '<code class="cf-math">$1</code>');
}

function parseCodeforcesDocument(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const stmt = doc.querySelector('.problem-statement');
  if (!stmt) return null;

  const timeLimit =
    stmt.querySelector('.header .time-limit')?.textContent?.replace('time limit per test', 'Time limit: ') || '';
  const memLimit =
    stmt.querySelector('.header .memory-limit')?.textContent?.replace('memory limit per test', 'Memory limit: ') || '';

  const inputs = [...stmt.querySelectorAll('.sample-test .input pre')].map((el) => {
    const lines = el.querySelectorAll('div');
    if (lines.length) {
      return [...lines].map((d) => d.textContent).join('\n').trim();
    }
    return el.innerText.trim();
  });

  const outputs = [...stmt.querySelectorAll('.sample-test .output pre')].map((el) => {
    const lines = el.querySelectorAll('div');
    if (lines.length) {
      return [...lines].map((d) => d.textContent).join('\n').trim();
    }
    return el.innerText.trim();
  });

  stmt.querySelector('.header')?.remove();

  stmt.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src && src.startsWith('/')) {
      img.setAttribute('src', `https://codeforces.com${src}`);
    }
  });

  return {
    statementHtml: cleanCodeforcesMath(stmt.innerHTML),
    timeLimit,
    memLimit,
    sampleTests: inputs.length ? inputs.map((inp, i) => ({ input: inp, expected: outputs[i] || '' })) : null,
  };
}

function parseCodeforcesMarkdownFallback(md) {
  const startIdx = md.toLowerCase().indexOf('time limit per test');
  const trimmed = startIdx !== -1 ? md.slice(Math.max(0, startIdx - 120)) : md;
  const endIdx = trimmed.indexOf('Codeforces (c) Copyright');
  const body = endIdx !== -1 ? trimmed.slice(0, endIdx) : trimmed;

  const timeMatch = body.match(/time limit per test\s*([^\n]+)/i);
  const memMatch = body.match(/memory limit per test\s*([^\n]+)/i);

  const sampleTests = [];
  const sampleRegex = /Input\s*\n+```[^\n]*\n([\s\S]*?)```\s*\n+Output\s*\n+```[^\n]*\n([\s\S]*?)```/gi;
  let m;
  while ((m = sampleRegex.exec(body)) !== null) {
    sampleTests.push({ input: m[1].trim(), expected: m[2].trim() });
  }

  const cleaned = body
    .replace(/^Title:.*$/gm, '')
    .replace(/^URL Source:.*$/gm, '')
    .replace(/^Markdown Content:.*$/gm, '')
    .replace(/\$\$\$([\s\S]*?)\$\$\$/g, '<code class="cf-math">$1</code>');

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      if (
        ['Input', 'Output', 'Examples', 'Example', 'Note', 'Interaction'].includes(block) ||
        block.startsWith('### ')
      ) {
        return `<div class="section-title">${escapeHtml(block.replace(/^###\s*/, ''))}</div>`;
      }
      if (block.startsWith('```')) {
        const codeText = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
        return `<pre>${escapeHtml(codeText.trim())}</pre>`;
      }
      return `<p>${block.replace(/\n/g, '<br/>')}</p>`;
    });

  return {
    statementHtml: blocks.join('\n'),
    timeLimit: timeMatch ? `Time limit: ${timeMatch[1].trim()}` : '',
    memLimit: memMatch ? `Memory limit: ${memMatch[1].trim()}` : '',
    sampleTests: sampleTests.length ? sampleTests : null,
  };
}

export default function PracticeArena({
  problem,
  onClose,
  onSaveProblemData,
  isRevisionMode = false,
  onRevisionComplete,
}) {
  const isLeetCode = problem.platform === 'LeetCode';
  const safeExternalUrl = getSafeProblemUrl(problem);
  const initialLang = problem.savedLang || 'cpp';
  const [leftTab, setLeftTab] = useState('question');
  const [lang, setLang] = useState(initialLang);
  const [snippets, setSnippets] = useState(isLeetCode ? FALLBACK_TEMPLATES : CF_TEMPLATES);
  const [code, setCode] = useState(
    problem.savedCode ||
      (isLeetCode
        ? FALLBACK_TEMPLATES[initialLang] || FALLBACK_TEMPLATES.cpp
        : CF_TEMPLATES[initialLang] || CF_TEMPLATES.cpp)
  );
  const [submittedCode, setSubmittedCode] = useState(problem.submittedCode || problem.savedCode || '');
  const [submittedLangLabel, setSubmittedLangLabel] = useState(problem.submittedLangLabel || '');
  const [loadingSubmitted, setLoadingSubmitted] = useState(false);

  const [notes, setNotes] = useState(problem.notes || '');
  const [statementHtml, setStatementHtml] = useState('');
  const [cfLimits, setCfLimits] = useState({ timeLimit: '', memLimit: '' });
  const [metaData, setMetaData] = useState(null);
  const [sampleTests, setSampleTests] = useState([{ input: '', expected: '' }]);
  const [loadingStatement, setLoadingStatement] = useState(false);

  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState('testcase');
  const [activeCaseIdx, setActiveCaseIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runResults, setRunResults] = useState(null);
  const [verdictBanner, setVerdictBanner] = useState(null);

  useEffect(() => {
    if (activeCaseIdx >= sampleTests.length) {
      setActiveCaseIdx(Math.max(0, sampleTests.length - 1));
    }
  }, [sampleTests.length, activeCaseIdx]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function fetchProblemDetails() {
      setLoadingStatement(true);
      setStatementHtml('');
      setCfLimits({ timeLimit: '', memLimit: '' });

      try {
        if (problem.platform === 'LeetCode' && problem.sourceId) {
          const query = `
            query questionDetail($titleSlug: String!) {
              question(titleSlug: $titleSlug) {
                content
                exampleTestcaseList
                metaData
                codeSnippets {
                  langSlug
                  code
                }
              }
            }
          `;
          const res = await fetch('/api/leetcode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, variables: { titleSlug: problem.sourceId } }),
            signal: controller.signal,
          });
          if (res.ok) {
            const json = await res.json();
            const q = json.data?.question;
            if (!cancelled && q) {
              setStatementHtml(q.content || '');
              try {
                if (q.metaData) setMetaData(JSON.parse(q.metaData));
              } catch {}

              if (Array.isArray(q.codeSnippets)) {
                const map = { ...FALLBACK_TEMPLATES };
                q.codeSnippets.forEach((s) => {
                  if (s.langSlug === 'cpp') map.cpp = s.code;
                  if (s.langSlug === 'python3') map.python3 = s.code;
                  if (s.langSlug === 'java') map.java = s.code;
                  if (s.langSlug === 'javascript') map.javascript = s.code;
                });
                setSnippets(map);
                setCode((prev) => {
                  if (problem.savedCode) return prev;
                  const isFallbackTemplate = Object.values(FALLBACK_TEMPLATES).includes(prev);
                  return isFallbackTemplate ? map[lang] || map.cpp : prev;
                });
              }

              const expectedOutputs = [];
              if (q.content) {
                const doc = new DOMParser().parseFromString(q.content, 'text/html');
                doc.querySelectorAll('pre').forEach((pre) => {
                  const match = pre.textContent.match(/Output:\s*([^\n]+)/);
                  if (match) expectedOutputs.push(match[1].trim());
                });
              }

              if (q.exampleTestcaseList?.length) {
                setSampleTests(
                  q.exampleTestcaseList.map((inp, idx) => ({
                    input: inp,
                    expected: expectedOutputs[idx] || '',
                  }))
                );
              }
            }
          }
        } else if (problem.platform === 'Codeforces') {
          let contestId = problem.contestId ? String(problem.contestId) : '';
          let index = problem.index ? String(problem.index) : '';

          if ((!contestId || !index) && problem.sourceId && problem.sourceId.includes('-')) {
            const parts = problem.sourceId.split('-');
            if (!contestId) contestId = parts[0] || '';
            if (!index) index = parts[1] || '';
          } else if ((!contestId || !index) && problem.number) {
            const m = String(problem.number).match(/^(\d+)([A-Za-z0-9]+)$/);
            if (m) {
              if (!contestId) contestId = m[1];
              if (!index) index = m[2];
            }
          }

          const numericCid = Number(contestId);
          if (!Number.isInteger(numericCid) || numericCid <= 0 || !index) {
            return;
          }
          const isGymProblem = numericCid >= 100000;
          const groupId = String(problem.groupId || '').trim();

          let parsed = null;
          const targetCfUrl = groupId
            ? `https://codeforces.com/group/${groupId}/contest/${numericCid}/problem/${index}`
            : isGymProblem
            ? `https://codeforces.com/gym/${numericCid}/problem/${index}`
            : `https://codeforces.com/contest/${numericCid}/problem/${index}`;

          const fetchStrategies = [
            fetch(
              `/api/cf-statement?contestId=${encodeURIComponent(numericCid)}&index=${encodeURIComponent(
                index
              )}&groupId=${encodeURIComponent(groupId)}`,
              { signal: controller.signal }
            )
              .then((r) => (r.ok ? r.json() : Promise.reject(new Error('proxy failed'))))
              .then((data) => {
                const p = data.html
                  ? parseCodeforcesDocument(data.html)
                  : data.markdown
                  ? parseCodeforcesMarkdownFallback(data.markdown)
                  : null;
                if (!p?.statementHtml) throw new Error('no statement');
                return p;
              }),
            ...[
              `https://api.allorigins.win/raw?url=${encodeURIComponent(targetCfUrl)}`,
              `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetCfUrl)}`,
            ].map((proxyUrl) =>
              fetch(proxyUrl, { signal: controller.signal })
                .then((r) => (r.ok ? r.text() : Promise.reject(new Error('proxy failed'))))
                .then((html) => {
                  const p = parseCodeforcesDocument(html);
                  if (!p?.statementHtml) throw new Error('no statement');
                  return p;
                })
            ),
          ];

          try {
            parsed = await Promise.any(fetchStrategies);
          } catch {
            // Last resort: authenticated page-context fetch. This is the only
            // reliable path for private group / ITMO Academy statements.
            try {
              const resp = await sendExtensionMessage({ type: 'FETCH_CF_PAGE', url: targetCfUrl });
              if (resp?.html) {
                const candidate = parseCodeforcesDocument(resp.html);
                if (candidate?.statementHtml) parsed = candidate;
              }
            } catch {
              parsed = null;
            }
          }

          if (!cancelled && parsed?.statementHtml) {
            setStatementHtml(parsed.statementHtml);
            setCfLimits({ timeLimit: parsed.timeLimit, memLimit: parsed.memLimit });
            if (parsed.sampleTests) {
              setSampleTests(parsed.sampleTests);
            }
          }
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          // Statement unavailable; fallback link renders below
        }
      } finally {
        if (!cancelled) setLoadingStatement(false);
      }
    }

    fetchProblemDetails();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [problem.id, problem.platform, problem.sourceId, problem.contestId, problem.index, problem.number, problem.groupId]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadSubmittedCode() {
      if (problem.submittedCode) {
        setSubmittedCode(problem.submittedCode);
        return;
      }
      if (problem.platform === 'LeetCode' && problem.latestAcId) {
        setLoadingSubmitted(true);
        try {
          const resp = await sendExtensionMessage({
            type: 'FETCH_LC_SUBMISSION_CODE',
            submissionId: problem.latestAcId,
          });
          const details = resp?.details;
          if (!cancelled && details?.code) {
            setSubmittedCode(details.code);
            const label = details.lang?.verboseName || details.lang?.name || '';
            setSubmittedLangLabel(label);
            await onSaveProblemData(problem, {
              submittedCode: details.code,
              submittedLangLabel: label,
            });
          }
        } finally {
          if (!cancelled) setLoadingSubmitted(false);
        }
      } else if (problem.platform === 'Codeforces' && problem.latestAcId && problem.contestId) {
        setLoadingSubmitted(true);
        try {
          let html = null;
          const res = await fetch(
            `/api/cf-submission?contestId=${encodeURIComponent(problem.contestId)}&submissionId=${encodeURIComponent(
              problem.latestAcId
            )}&groupId=${encodeURIComponent(problem.groupId || '')}`,
            { signal: controller.signal }
          );
          if (res.ok) {
            const data = await res.json();
            html = data.html;
          }
          if (!html && !cancelled) {
            const subPath = Number(problem.contestId) >= 100000 ? 'gym' : 'contest';
            const subUrl = problem.groupId
              ? `https://codeforces.com/group/${problem.groupId}/contest/${problem.contestId}/submission/${problem.latestAcId}`
              : `https://codeforces.com/${subPath}/${problem.contestId}/submission/${problem.latestAcId}`;
            const extResp = await sendExtensionMessage({ type: 'FETCH_CF_PAGE', url: subUrl });
            html = extResp?.html || null;
          }
          if (html && !cancelled) {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const srcEl = doc.querySelector('#program-source-text');
            if (srcEl?.textContent) {
              const cfCode = srcEl.textContent;
              setSubmittedCode(cfCode);
              await onSaveProblemData(problem, { submittedCode: cfCode });
            }
          }
        } catch {
          // Ignore if Codeforces restricts submission source or request aborted
        } finally {
          if (!cancelled) setLoadingSubmitted(false);
        }
      }
    }

    loadSubmittedCode();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [problem.id, problem.platform, problem.latestAcId, problem.contestId]);

  const handleLanguageChange = (nextLang) => {
    setLang(nextLang);
    setCode(snippets[nextLang] || (isLeetCode ? FALLBACK_TEMPLATES[nextLang] : CF_TEMPLATES[nextLang]));
  };

  const handleSaveProgress = async (extraPatch = {}) => {
    setSaving(true);
    try {
      await onSaveProblemData(problem, {
        notes,
        savedCode: code,
        savedLang: lang,
        ...extraPatch,
      });
    } finally {
      setSaving(false);
    }
  };

  const executeCode = async (isSubmit = false) => {
    setRunning(true);
    setConsoleOpen(true);
    setConsoleTab('result');
    setVerdictBanner(null);

    try {
      const results = [];
      for (let i = 0; i < sampleTests.length; i += 1) {
        const tc = sampleTests[i];
        const expected = (tc.expected || '').trim();
        const prepared = prepareExecution({
          platform: problem.platform,
          lang,
          userCode: code,
          metaData,
          testInput: tc.input || '',
        });

        if (lang === 'javascript') {
          const res = await runJavaScriptInWorker(prepared.source, prepared.stdin || '');
          const stdout = (res.stdout || '').trim();
          const stderr = (res.stderr || '').trim();
          const hasError = !res.ok || Boolean(stderr);
          const passed = !hasError && outputsMatch(expected, stdout);
          results.push({
            caseNum: i + 1,
            input: tc.input,
            expected,
            actual: stderr || stdout || '(no output)',
            passed,
            isError: hasError,
          });
          continue;
        }

        const wb = WANDBOX_COMPILERS[lang] || WANDBOX_COMPILERS.cpp;
        const wbCode =
          lang === 'java' ? prepared.source.replace(/\bpublic\s+class\s+/g, 'class ') : prepared.source;

        let res;
        let data;
        const localExec = await requestLocalRunner({
          lang,
          code: prepared.source,
          stdin: prepared.stdin || '',
        });

        // Local first. If the local toolchain is missing or cold-compilation
        // timed out, retry on Wandbox instead of surfacing a false failure.
        if (localExec && !localResultNeedsRemoteFallback(localExec.data)) {
          ({ res, data } = localExec);
        } else {
          try {
            ({ res, data } = await requestWandbox({
              compiler: wb.compiler,
              options: wb.options,
              code: wbCode,
              stdin: prepared.stdin || '',
            }));
          } catch (err) {
            if (localExec?.data) {
              ({ res, data } = localExec);
            } else {
              results.push({
                caseNum: i + 1,
                input: tc.input,
                expected,
                actual: `Runner unavailable: ${err.message}`,
                passed: false,
                isError: true,
              });
              continue;
            }
          }
        }

        if (!res.ok || (data.status === undefined && !data.compiler_error && !data.program_output)) {
          const errMsg = data?.error || `Runner error (HTTP ${res.status})`;
          results.push({
            caseNum: i + 1,
            input: tc.input,
            expected,
            actual: errMsg,
            passed: false,
            isError: true,
          });
          continue;
        }

        const compileErr = (data.compiler_error || '').trim();
        const runErr = (data.program_error || '').trim();
        const stdout = (data.program_output || '').trim();
        const exitCode = Number(data.status ?? 0);
        const isCompileError = String(data.status) !== '0' && !stdout && (compileErr || runErr);
        const hasError = Boolean(isCompileError || runErr || (Number.isFinite(exitCode) && exitCode !== 0 && !stdout));
        const passed = !hasError && outputsMatch(expected, stdout);
        results.push({
          caseNum: i + 1,
          input: tc.input,
          expected,
          actual: compileErr || runErr || stdout || '(no output)',
          passed,
          isError: hasError,
        });
      }

      const allPassed = results.every((r) => r.passed);
      setRunResults(results);

      if (isSubmit) {
        const practicedAt = getLocalDateStr(0);
        if (allPassed) {
          setSubmittedCode(code);
          setVerdictBanner({
            ok: true,
            title: 'Accepted',
            detail: isRevisionMode
              ? 'Revision verified. Advancing spaced-repetition stage…'
              : `Passed ${results.length}/${results.length} test cases.`,
          });
          await handleSaveProgress({
            submittedCode: code,
            lastPracticedAt: practicedAt,
          });
          // Submit advances spaced repetition for both revision-mode and
          // free practice runs, so a verified solve is never left stale.
          if (onRevisionComplete) {
            await onRevisionComplete(problem);
          }
        } else {
          setVerdictBanner({
            ok: false,
            title: 'Wrong Answer / Execution Error',
            detail: 'Review the case output below and try again.',
          });
          // Record the practice attempt even when the verdict is wrong; only
          // the accepted submission is stored as `submittedCode`.
          await handleSaveProgress({ lastPracticedAt: practicedAt });
        }
      }
    } catch (err) {
      setRunResults([
        {
          caseNum: 1,
          input: '',
          expected: '',
          actual: `Execution error: ${err.message}`,
          passed: false,
          isError: true,
        },
      ]);
      if (isSubmit) {
        setVerdictBanner({
          ok: false,
          title: 'Runner Unavailable',
          detail: err.message,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const editorExtensions = useMemo(() => {
    const languageExt =
      lang === 'python3'
        ? python()
        : lang === 'java'
        ? java()
        : lang === 'javascript'
        ? javascript()
        : cpp();
    return [
      languageExt,
      indentUnit.of('    '),
      closeBrackets(),
      keymap.of([...closeBracketsKeymap, indentWithTab]),
      EditorView.lineWrapping,
      EditorView.theme({
        '&': { height: '100%', backgroundColor: 'transparent' },
        '.cm-scroller': {
          fontFamily: 'var(--mono)',
          fontSize: '12.5px',
          lineHeight: '1.65',
        },
        '.cm-gutters': {
          backgroundColor: 'rgba(255,255,255,0.016)',
          borderRight: '1px solid rgba(255,255,255,0.045)',
          color: 'rgba(255,255,255,0.16)',
        },
        '.cm-activeLineGutter': { backgroundColor: 'transparent' },
        '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.025)' },
        '.cm-content': { padding: '12px 0', caretColor: 'var(--sage)' },
      }),
    ];
  }, [lang]);

  return (
    <div className="practice-arena-overlay">
      <header className="arena-topbar">
        <div className="arena-left-nav">
          <button className="lc-nav-btn" onClick={onClose}>
            <ArrowLeft size={14} strokeWidth={1.5} /> {isRevisionMode ? 'Revision Queue' : 'Back'}
          </button>
          <span className="arena-divider" />
          <span className="arena-problem-title">
            {problem.number ? `${problem.number}. ` : ''}
            {problem.title}
          </span>
          {isRevisionMode && <span className="stage-pill-tag revision-badge">Revision Mode</span>}
        </div>

        <div className="arena-center-actions">
          <button className="lc-run-btn" onClick={() => executeCode(false)} disabled={running}>
            <Play size={13} strokeWidth={1.5} /> {running ? 'Running…' : 'Run'}
          </button>
          <button className="lc-submit-btn" onClick={() => executeCode(true)} disabled={running}>
            <Check size={13} strokeWidth={1.5} /> Submit
          </button>
        </div>

        <div className="arena-right-nav">
          {safeExternalUrl && (
            <a href={safeExternalUrl} target="_blank" rel="noreferrer" className="lc-nav-btn" style={{ textDecoration: 'none' }}>
              Open <ArrowUpRight size={13} strokeWidth={1.5} />
            </a>
          )}
          {isRevisionMode && onRevisionComplete && (
            <button
              className="lc-nav-btn revision-action-btn"
              title="Mark revision complete manually"
              disabled={saving}
              onClick={async () => {
                await handleSaveProgress({ lastPracticedAt: getLocalDateStr(0) });
                await onRevisionComplete(problem);
              }}
            >
              <Flame size={13} strokeWidth={1.5} /> Mark Revised
            </button>
          )}
          <button className="lc-nav-btn" disabled={saving} onClick={() => handleSaveProgress()}>
            <Save size={13} strokeWidth={1.5} /> {saving ? 'Saving…' : 'Save Progress'}
          </button>
        </div>
      </header>

      <div className="arena-split">
        <section className="arena-pane left-pane">
          <div className="pane-tabs">
            <button className={leftTab === 'question' ? 'active' : ''} onClick={() => setLeftTab('question')}>
              <BookOpen size={13} strokeWidth={1.5} /> Description
            </button>
            <button className={leftTab === 'notes' ? 'active' : ''} onClick={() => setLeftTab('notes')}>
              <FileText size={13} strokeWidth={1.5} /> Strategy Notes
            </button>
            <button className={leftTab === 'saved' ? 'active' : ''} onClick={() => setLeftTab('saved')}>
              <Code2 size={13} strokeWidth={1.5} /> Saved Solution
            </button>
          </div>

          <div className="pane-body lc-description-body">
            {leftTab === 'question' && (
              <div className="question-content">
                <h1 className="lc-q-title">
                  {problem.number ? `${problem.number}. ` : ''}
                  {problem.title}
                </h1>
                <div className="lc-badge-row">
                  <span
                    className={`difficulty-badge ${
                      problem.difficulty === 'Easy'
                        ? 'easy-badge'
                        : problem.difficulty === 'Hard'
                        ? 'hard-badge'
                        : /^\d/.test(String(problem.difficulty || ''))
                        ? 'rating-badge'
                        : problem.difficulty === 'Unrated'
                        ? 'unrated-badge'
                        : 'medium-badge'
                    }`}
                  >
                    {problem.difficulty || 'Unrated'}
                  </span>
                  <span className="lc-pill">{problem.platform}</span>
                  {cfLimits.timeLimit && <span className="lc-pill">{cfLimits.timeLimit}</span>}
                  {cfLimits.memLimit && <span className="lc-pill">{cfLimits.memLimit}</span>}
                  {(problem.topics || []).map((t) => (
                    <span className="lc-pill" key={t}>
                      {t}
                    </span>
                  ))}
                </div>

                {loadingStatement ? (
                  <div className="skeleton-stack">
                    <div className="skeleton-shimmer" style={{ width: '65%', height: 14 }} />
                    <div className="skeleton-shimmer" style={{ width: '92%', height: 14 }} />
                    <div className="skeleton-shimmer" style={{ width: '84%', height: 14 }} />
                    <div className="skeleton-shimmer" style={{ width: '100%', height: 76, marginTop: 6 }} />
                  </div>
                ) : statementHtml ? (
                  <div
                    className="fetched-statement lc-prose cf-statement-render"
                    dangerouslySetInnerHTML={{ __html: statementHtml }}
                  />
                ) : (
                  <div className="fallback-statement">
                    <p style={{ marginBottom: 12 }}>
                      Statement preview unavailable automatically. You can open the original problem or paste sample
                      cases into the Console below.
                    </p>
                    {safeExternalUrl && (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="secondary-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        Open Original Problem on {problem.platform} <ArrowUpRight size={13} strokeWidth={1.5} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'notes' && (
              <div className="arena-notes-box">
                <h3>Approach & Strategy Notes</h3>
                <p className="muted-copy">
                  Document the pattern, invariant, and complexity so you can recall it in seconds.
                </p>
                <textarea
                  rows={14}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write your key insight, edge cases, and time/space complexity..."
                />
                <button className="primary-btn" disabled={saving} onClick={() => handleSaveProgress()}>
                  <Check size={14} strokeWidth={1.5} /> {saving ? 'Saving…' : 'Save Notes'}
                </button>
              </div>
            )}

            {leftTab === 'saved' && (
              <div className="arena-saved-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3>Accepted Solution</h3>
                  {submittedLangLabel && <span className="lc-pill">{submittedLangLabel}</span>}
                </div>
                {loadingSubmitted ? (
                  <div className="skeleton-stack">
                    <div className="skeleton-shimmer" style={{ width: '100%', height: 120 }} />
                  </div>
                ) : submittedCode ? (
                  <>
                    <pre className="saved-code-preview">{submittedCode}</pre>
                    <button className="secondary-btn" onClick={() => setCode(submittedCode)}>
                      Load into Editor
                    </button>
                  </>
                ) : (
                  <p className="muted-copy">
                    No submitted code saved yet. Submit your solution here or sync your account in Settings.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="arena-pane right-pane">
          <div className="editor-toolbar">
            <div className="editor-lang-group">
              <Code2 size={14} strokeWidth={1.5} color="#3FB950" />
              <select value={lang} onChange={(e) => handleLanguageChange(e.target.value)}>
                <option value="cpp">C++</option>
                <option value="python3">Python3</option>
                <option value="java">Java</option>
                <option value="javascript">JavaScript</option>
              </select>
            </div>
            <button
              className="icon-btn"
              title="Reset to default template"
              onClick={() => setCode(snippets[lang] || (isLeetCode ? FALLBACK_TEMPLATES[lang] : CF_TEMPLATES[lang]))}
            >
              <RotateCcw size={14} strokeWidth={1.5} />
            </button>
          </div>

          <div className="code-editor-wrap">
            <CodeMirror
              value={code}
              height="100%"
              theme={oneDark}
              extensions={editorExtensions}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                highlightActiveLine: true,
                foldGutter: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                indentOnInput: true,
                tabSize: 4,
              }}
              onChange={(value) => setCode(value)}
            />
          </div>

          <div className={`arena-console ${consoleOpen ? 'open' : 'collapsed'}`}>
            <div className="console-header">
              <div className="console-tabs">
                <button className={consoleTab === 'testcase' ? 'active' : ''} onClick={() => setConsoleTab('testcase')}>
                  <Terminal size={13} strokeWidth={1.5} /> Testcase ({sampleTests.length})
                </button>
                <button className={consoleTab === 'result' ? 'active' : ''} onClick={() => setConsoleTab('result')}>
                  Test Result
                </button>
              </div>
              <button className="icon-btn" onClick={() => setConsoleOpen((v) => !v)}>
                {consoleOpen ? 'Hide' : 'Show'}
              </button>
            </div>

            {consoleOpen && (
              <div className="console-body">
                {consoleTab === 'testcase' && (
                  <div className="testcase-editor">
                    <div className="case-pills">
                      {sampleTests.map((_, idx) => (
                        <button
                          key={idx}
                          className={activeCaseIdx === idx ? 'active' : ''}
                          onClick={() => setActiveCaseIdx(idx)}
                        >
                          Case {idx + 1}
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          setSampleTests([...sampleTests, { input: '', expected: '' }]);
                          setActiveCaseIdx(sampleTests.length);
                        }}
                      >
                        +
                      </button>
                    </div>

                    <div className="case-inputs">
                      <label>
                        <span>Input</span>
                        <textarea
                          rows={3}
                          value={sampleTests[activeCaseIdx]?.input || ''}
                          onChange={(e) => {
                            const copy = [...sampleTests];
                            copy[activeCaseIdx] = { ...copy[activeCaseIdx], input: e.target.value };
                            setSampleTests(copy);
                          }}
                        />
                      </label>
                      <label>
                        <span>Expected Output</span>
                        <textarea
                          rows={3}
                          value={sampleTests[activeCaseIdx]?.expected || ''}
                          onChange={(e) => {
                            const copy = [...sampleTests];
                            copy[activeCaseIdx] = { ...copy[activeCaseIdx], expected: e.target.value };
                            setSampleTests(copy);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}

                {consoleTab === 'result' && (
                  <div className="test-results-view">
                    {verdictBanner && (
                      <div className={`verdict-banner ${verdictBanner.ok ? 'accepted' : 'rejected'}`}>
                        {verdictBanner.ok ? <CheckCircle2 size={16} strokeWidth={1.5} /> : <XCircle size={16} strokeWidth={1.5} />}
                        <div>
                          <b>{verdictBanner.title}</b>
                          <p>{verdictBanner.detail}</p>
                        </div>
                      </div>
                    )}

                    {!runResults ? (
                      <p className="muted-copy">Run your code to inspect test case output.</p>
                    ) : (
                      runResults.map((r) => (
                        <div key={r.caseNum} className={`result-card ${r.passed ? 'pass' : 'fail'}`}>
                          <div className="rc-head">
                            <b>Case {r.caseNum}</b>
                            <span>{r.passed ? 'Passed' : 'Failed'}</span>
                          </div>
                          {r.input && (
                            <div className="rc-line">
                              <small>Input:</small>
                              <code>{r.input}</code>
                            </div>
                          )}
                          <div className="rc-line">
                            <small>Output:</small>
                            <code>{r.actual}</code>
                          </div>
                          {r.expected && (
                            <div className="rc-line">
                              <small>Expected:</small>
                              <code>{r.expected}</code>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}