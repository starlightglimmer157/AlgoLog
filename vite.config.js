import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Fetch with an abort timeout — short by default so we race fast
async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

// Race all candidates simultaneously; return first with valid HTML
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

function codeforcesFetcherPlugin() {
  return {
    name: 'codeforces-fetcher',
    configureServer(server) {
      server.middlewares.use('/api/cf-statement', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const urlObj = new URL(req.url, 'http://localhost');
          const contestId = urlObj.searchParams.get('contestId');
          const index = urlObj.searchParams.get('index');

          if (!contestId || !index) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Missing contestId or index' }));
            return;
          }

          const isGym = Number(contestId) >= 100000;
          const primary = isGym
            ? `https://codeforces.com/gym/${contestId}/problem/${index}`
            : `https://codeforces.com/contest/${contestId}/problem/${index}`;
          const mirror1 = isGym
            ? `https://m1.codeforces.com/gym/${contestId}/problem/${index}`
            : `https://m1.codeforces.com/contest/${contestId}/problem/${index}`;
          const psUrl = `https://codeforces.com/problemset/problem/${contestId}/${index}`;

          // All mirrors + proxies race in parallel — first valid HTML wins
          const htmlCandidates = [
            primary,
            mirror1,
            ...(isGym ? [] : [psUrl]),
            `https://api.allorigins.win/raw?url=${encodeURIComponent(primary)}`,
            `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(primary)}`,
          ];

          try {
            const html = await raceCandidates(htmlCandidates, (t) => t.includes('problem-statement'));
            res.end(JSON.stringify({ ok: true, html }));
            return;
          } catch {}

          // Jina markdown fallback (also has 3s timeout via raceCandidates)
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

          if (!contestId || !submissionId) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
            return;
          }

          const isGym = Number(contestId) >= 100000;
          const directUrl = isGym
            ? `https://codeforces.com/gym/${contestId}/submission/${submissionId}`
            : `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;

          const candidates = [
            directUrl,
            `https://m1.codeforces.com/${isGym ? 'gym' : 'contest'}/${contestId}/submission/${submissionId}`,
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