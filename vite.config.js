import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

async function raceCandidates(candidates, validate, timeoutMs = 3000) {
  const tryOne = async (url) => {
    const r = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      },
      timeoutMs
    );
    if (!r.ok) throw new Error(`${r.status}`);
    const text = await r.text();
    if (!validate(text)) throw new Error('no match');
    return text;
  };
  return Promise.any(candidates.map(tryOne));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function resolveGppExecutable() {
  const candidates = [
    'C:\\msys64\\ucrt64\\bin\\g++.exe',
    'C:\\msys64\\mingw64\\bin\\g++.exe',
    'g++',
  ];
  for (const bin of candidates) {
    if (bin === 'g++' || fs.existsSync(bin)) return bin;
  }
  return 'g++';
}

function optimizeCppHeadersForFastCompile(source) {
  // Compiling <bits/stdc++.h> cold on Windows MSYS2 + Defender frequently takes 10-14s.
  // Replacing it with the standard competitive/LeetCode headers compiles in ~0.5s.
  if (!source.includes('bits/stdc++.h')) return source;
  const fastHeaders = [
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
    '#include <list>',
    '#include <array>',
    '#include <bitset>',
    '#include <cmath>',
    '#include <numeric>',
    '#include <climits>',
    '#include <cfloat>',
    '#include <cstdint>',
    '#include <cstring>',
    '#include <cstdio>',
    '#include <cstdlib>',
    '#include <cctype>',
    '#include <cassert>',
    '#include <cerrno>',
    '#include <sstream>',
    '#include <iomanip>',
    '#include <functional>',
    '#include <tuple>',
    '#include <utility>',
    '#include <optional>',
    '#include <limits>',
    '#include <memory>',
    '#include <iterator>',
    '#include <type_traits>',
    '#include <string_view>',
    '#include <chrono>',
    '#include <random>',
    '#include <regex>',
  ].join('\n');
  return source.replace(/#include\s*[<"]bits\/stdc\+\+\.h[>"]/g, fastHeaders);
}

function runCommand(cmd, args, { cwd, stdin = '', timeoutMs = 30000, env } = {}) {
  return new Promise((resolve) => {
    const child = execFile(
      cmd,
      args,
      {
        cwd,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024 * 4,
        windowsHide: true,
        env: env || process.env,
      },
      (err, stdout, stderr) => {
        if (err) {
          const timedOut = Boolean(err.killed) || err.signal === 'SIGTERM';
          const missingBin = err.code === 'ENOENT';
          resolve({
            ok: false,
            missingBin,
            timedOut,
            exitCode: typeof err.code === 'number' ? err.code : 1,
            stdout: String(stdout || ''),
            stderr: timedOut
              ? `Time Limit Exceeded (${Math.round(timeoutMs / 1000)}s)`
              : String(stderr || err.message || ''),
          });
          return;
        }
        resolve({
          ok: true,
          missingBin: false,
          timedOut: false,
          exitCode: 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
        });
      }
    );

    if (child.stdin) {
      child.stdin.write(stdin || '');
      child.stdin.end();
    }
  });
}

async function compileAndRunLocally({ lang, code, stdin }) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'algolog-run-'));
  try {
    if (lang === 'cpp') {
      const gpp = resolveGppExecutable();
      const gppDir = path.dirname(gpp);
      const env =
        gpp !== 'g++'
          ? { ...process.env, PATH: `${gppDir};${process.env.PATH || ''}` }
          : process.env;
      const srcFile = path.join(tempDir, 'main.cpp');
      const exeFile = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main.out');
      const fastCode = optimizeCppHeadersForFastCompile(code);
      fs.writeFileSync(srcFile, fastCode, 'utf8');

      // -O0 compiles 3x faster than -O2 on local test runs; 35s timeout prevents cold-cache TLE
      const compile = await runCommand(
        gpp,
        ['-std=gnu++20', '-O0', srcFile, '-o', exeFile],
        { cwd: tempDir, timeoutMs: 35000, env }
      );
      if (compile.missingBin) return { available: false };
      if (!compile.ok) {
        return {
          available: true,
          status: '1',
          compiler_error: compile.stderr || 'Compilation failed',
          program_error: '',
          program_output: '',
        };
      }

      const run = await runCommand(exeFile, [], { cwd: tempDir, stdin, timeoutMs: 6000, env });
      return {
        available: true,
        status: run.ok ? '0' : String(run.exitCode || 1),
        compiler_error: '',
        program_error: run.ok ? '' : run.stderr,
        program_output: run.stdout,
      };
    }

    if (lang === 'python3' || lang === 'python' || lang === 'py') {
      const srcFile = path.join(tempDir, 'main.py');
      fs.writeFileSync(srcFile, code, 'utf8');
      const attempts = [
        ['python', [srcFile]],
        ['python3', [srcFile]],
        ['py', ['-3', srcFile]],
      ];
      let run = null;
      for (const [cmd, args] of attempts) {
        run = await runCommand(cmd, args, { cwd: tempDir, stdin, timeoutMs: 6000 });
        if (!run.missingBin) break;
      }
      if (!run || run.missingBin) return { available: false };
      return {
        available: true,
        status: run.ok ? '0' : String(run.exitCode || 1),
        compiler_error: '',
        program_error: run.ok ? '' : run.stderr,
        program_output: run.stdout,
      };
    }

    if (lang === 'java') {
      const srcFile = path.join(tempDir, 'Main.java');
      fs.writeFileSync(srcFile, code, 'utf8');
      const compile = await runCommand('javac', [srcFile], { cwd: tempDir, timeoutMs: 25000 });
      if (compile.missingBin) return { available: false };
      if (!compile.ok) {
        return {
          available: true,
          status: '1',
          compiler_error: compile.stderr || 'Java compilation failed',
          program_error: '',
          program_output: '',
        };
      }
      const run = await runCommand('java', ['-cp', tempDir, 'Main'], {
        cwd: tempDir,
        stdin,
        timeoutMs: 6000,
      });
      return {
        available: true,
        status: run.ok ? '0' : String(run.exitCode || 1),
        compiler_error: '',
        program_error: run.ok ? '' : run.stderr,
        program_output: run.stdout,
      };
    }

    return { available: false };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

function codeforcesFetcherPlugin() {
  return {
    name: 'codeforces-fetcher',
    configureServer(server) {
      server.middlewares.use('/api/compile', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const lang = String(body?.lang || 'cpp');
          const code = String(body?.code || '');
          const stdin = String(body?.stdin || '');
          if (!code.trim()) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Code is empty' }));
            return;
          }
          const result = await compileAndRunLocally({ lang, code, stdin });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, available: false, error: err?.message || 'Local runner error' }));
        }
      });

      server.middlewares.use('/api/cf-statement', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const urlObj = new URL(req.url, 'http://localhost');
          const contestId = urlObj.searchParams.get('contestId');
          const index = urlObj.searchParams.get('index');
          const groupId = urlObj.searchParams.get('groupId') || '';

          if (!contestId || !index) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Missing contestId or index' }));
            return;
          }

          const isGym = Number(contestId) >= 100000;
          const primary = groupId
            ? `https://codeforces.com/group/${groupId}/contest/${contestId}/problem/${index}`
            : isGym
            ? `https://codeforces.com/gym/${contestId}/problem/${index}`
            : `https://codeforces.com/contest/${contestId}/problem/${index}`;
          const mirror1 = groupId
            ? `https://m1.codeforces.com/group/${groupId}/contest/${contestId}/problem/${index}`
            : isGym
            ? `https://m1.codeforces.com/gym/${contestId}/problem/${index}`
            : `https://m1.codeforces.com/contest/${contestId}/problem/${index}`;
          const psUrl = `https://codeforces.com/problemset/problem/${contestId}/${index}`;

          const htmlCandidates = [
            primary,
            mirror1,
            ...(isGym || groupId ? [] : [psUrl]),
            `https://api.allorigins.win/raw?url=${encodeURIComponent(primary)}`,
            `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(primary)}`,
          ];

          try {
            const html = await raceCandidates(htmlCandidates, (t) => t.includes('problem-statement'));
            res.end(JSON.stringify({ ok: true, html }));
            return;
          } catch {}

          try {
            const jinaHtml = await raceCandidates(
              [`https://r.jina.ai/${primary}`],
              (t) => t.toLowerCase().includes('time limit'),
              5000
            );
            res.end(JSON.stringify({ ok: true, markdown: jinaHtml }));
            return;
          } catch {}

          res.statusCode = 502;
          res.end(JSON.stringify({ ok: false, error: 'All Codeforces mirrors blocked' }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.middlewares.use('/api/cf-submission', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const urlObj = new URL(req.url, 'http://localhost');
          const contestId = urlObj.searchParams.get('contestId');
          const submissionId = urlObj.searchParams.get('submissionId');
          const groupId = urlObj.searchParams.get('groupId') || '';

          if (!contestId || !submissionId) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
            return;
          }

          const isGym = Number(contestId) >= 100000;
          const directUrl = groupId
            ? `https://codeforces.com/group/${groupId}/contest/${contestId}/submission/${submissionId}`
            : isGym
            ? `https://codeforces.com/gym/${contestId}/submission/${submissionId}`
            : `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;

          const candidates = [
            directUrl,
            groupId
              ? `https://m1.codeforces.com/group/${groupId}/contest/${contestId}/submission/${submissionId}`
              : `https://m1.codeforces.com/${isGym ? 'gym' : 'contest'}/${contestId}/submission/${submissionId}`,
            `https://api.allorigins.win/raw?url=${encodeURIComponent(directUrl)}`,
            `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(directUrl)}`,
          ];

          try {
            const html = await raceCandidates(candidates, (t) => t.includes('program-source-text'));
            res.end(JSON.stringify({ ok: true, html }));
            return;
          } catch {}

          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false }));
        } catch {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false }));
        }
      });

      server.middlewares.use('/api/fetch-tracker', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const urlObj = new URL(req.url, 'http://localhost');
          const targetUrl = urlObj.searchParams.get('url');
          if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Valid http(s) URL required' }));
            return;
          }

          const strategies = [
            async () => {
              const r = await fetchWithTimeout(
                targetUrl,
                {
                  headers: {
                    'User-Agent':
                      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    Accept: 'text/html,text/csv,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                    'Cache-Control': 'no-cache',
                  },
                },
                10000
              );
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return await r.text();
            },
            async () => {
              const r = await fetchWithTimeout(
                `https://r.jina.ai/${encodeURIComponent(targetUrl)}`,
                { headers: { Accept: 'text/plain' } },
                15000
              );
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return await r.text();
            },
            async () => {
              const r = await fetchWithTimeout(
                `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
                { headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } },
                10000
              );
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return await r.text();
            },
            async () => {
              const r = await fetchWithTimeout(
                `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
                { headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } },
                10000
              );
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return await r.text();
            },
          ];

          let html = '';
          let lastError = null;
          for (const strategy of strategies) {
            try {
              html = await strategy();
              if (html && html.trim().length > 20) break;
            } catch (err) {
              lastError = err;
              continue;
            }
          }

          if (!html || html.trim().length < 20) {
            throw lastError || new Error('Could not fetch readable content from URL');
          }

          res.end(JSON.stringify({ ok: true, html: html.slice(0, 200000) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Fetch failed' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const geminiKey = (env.VITE_GEMINI_API_KEY || env.GEMINI_API_KEY || '').trim();
  const groqKey = (env.VITE_GROQ_API_KEY || env.GROQ_API_KEY || '').trim();

  return {
    envDir: __dirname,
    plugins: [react(), codeforcesFetcherPlugin()],
    define: {
      'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify(geminiKey),
      'import.meta.env.VITE_GROQ_API_KEY': JSON.stringify(groqKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5174,
      proxy: {
        '/api/leetcode': {
          target: 'https://leetcode.com',
          changeOrigin: true,
          rewrite: () => '/graphql',
          headers: {
            Origin: 'https://leetcode.com',
            Referer: 'https://leetcode.com/',
          },
        },
      },
    },
  };
});