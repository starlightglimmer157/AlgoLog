/**
 * Unified provider-agnostic AI client (5-step failover cascade).
 *
 * API keys are read statically from Vite environment variables:
 * `VITE_GEMINI_API_KEY` and `VITE_GROQ_API_KEY`.
 *
 * Failover order on 429 / 503 / 404 / timeout (25s per attempt):
 *   1. Primary:        gemini-3.5-flash-lite    (Fast, reliable, 1M context)
 *   2. Premium:        openai/gpt-oss-120b      (High capacity, 120B parameters)
 *   3. Fast backup:    gemini-3.8-flash         (Latest Gemini Flash)
 *   4. Balanced:       qwen/qwen3.8-27b         (27B parameter model)
 *   5. Ultra-reliable: openai/gpt-oss-20b       (Ultra-fast fallback)
 */

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export const AI_MODEL_ID = 'gemini-3.5-flash-lite';
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 25000;

export const AI_FAILOVER_CHAIN = [
  { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Primary (Fast)' },
  { provider: 'groq', model: 'openai/gpt-oss-120b', label: 'Premium Capacity' },
  { provider: 'gemini', model: 'gemini-3.8-flash', label: 'Fast Backup' },
  { provider: 'groq', model: 'qwen/qwen3.8-27b', label: 'Balanced Performance' },
  { provider: 'groq', model: 'openai/gpt-oss-20b', label: 'Ultra-Reliable' },
];

export const Schema = {
  object({ properties = {}, required } = {}) {
    const out = { type: 'OBJECT', properties };
    if (Array.isArray(required) && required.length) out.required = required;
    return out;
  },
  array({ items } = {}) {
    return { type: 'ARRAY', items };
  },
  string() {
    return { type: 'STRING' };
  },
  enumString({ enum: values = [] } = {}) {
    return { type: 'STRING', enum: values };
  },
};

function cleanKey(raw) {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '');
}

// Static literal dot-access is required so Vite's build/dev transform replaces
// these expressions with the values from .env.local at compile time.
export function getEnvGeminiApiKey() {
  return cleanKey(import.meta.env.VITE_GEMINI_API_KEY);
}
export function getGeminiApiKey() {
  return getEnvGeminiApiKey();
}

export function getEnvGroqApiKey() {
  return cleanKey(import.meta.env.VITE_GROQ_API_KEY);
}
export function getGroqApiKey() {
  return getEnvGroqApiKey();
}

export function getAiKeyStatus() {
  const hasGemini = Boolean(getEnvGeminiApiKey());
  const hasGroq = Boolean(getEnvGroqApiKey());
  return {
    hasGemini,
    hasGroq,
    ready: hasGemini || hasGroq,
    geminiSource: hasGemini ? 'env' : 'missing',
    groqSource: hasGroq ? 'env' : 'missing',
  };
}

export function describeAiError(err) {
  const message = String(err?.message || '');
  const status = err?.status;
  if (/no api keys/i.test(message)) {
    return 'Missing API keys: set VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY in .env.local and restart dev server.';
  }
  if (/api.?key|permission|401|403|unauthor/i.test(message) || status === 401 || status === 403) {
    return `Auth error (${status || '401/403'}) — check VITE_GEMINI_API_KEY / VITE_GROQ_API_KEY`;
  }
  if (/not found|404/i.test(message) || status === 404) {
    return `Model endpoint not found (404): ${message.slice(0, 90)}`;
  }
  if (/quota|429|503|overload|rate.?limit|high.?demand/i.test(message) || status === 429 || status === 503) {
    return `Rate limited (${status || '429/503'}) — all backup providers busy`;
  }
  if (/blocked|safety|finish.?reason|recitation/i.test(message)) {
    return 'Response blocked by safety filters. Try again in a moment.';
  }
  if (/too large|payload|413|exceeds/i.test(message) || status === 413) {
    return 'Payload too large (413) — try a smaller image/PDF or split the plan.';
  }
  if (status && status >= 500) {
    return `Provider error (${status}) — backup cascade exhausted`;
  }
  return message.slice(0, 140) || 'AI features are temporarily unavailable.';
}

function normalizeParts(parts) {
  if (typeof parts === 'string') return [{ text: parts }];
  if (!Array.isArray(parts)) return [{ text: String(parts || '') }];
  return parts.map((part) => {
    if (typeof part === 'string') return { text: part };
    if (part?.inlineData) {
      return {
        inlineData: {
          mimeType: part.inlineData.mimeType,
          data: part.inlineData.data,
        },
      };
    }
    if (part?.text !== undefined) return { text: String(part.text) };
    return part;
  });
}

function hasInlineMedia(parts) {
  return parts.some((p) => Boolean(p?.inlineData));
}

function extractTextPrompt(parts) {
  return parts
    .map((p) => (p?.text ? String(p.text) : ''))
    .filter(Boolean)
    .join('\n\n');
}

function stripJsonFences(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('```')) {
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return s;
}

async function fetchWithAttemptTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiModel({ model, apiKey, schema, parts, timeoutMs }) {
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  // Gemini 3.5+ models deprecate custom temperature/topP/topK and ignore or reject them.
  const res = await fetchWithAttemptTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      }),
    },
    timeoutMs
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    const err = new Error(`Gemini (${model}) HTTP ${res.status}: ${errMsg}`);
    err.status = res.status;
    throw err;
  }

  const blockReason = data?.promptFeedback?.blockReason;
  const candidate = data?.candidates?.[0];
  if (blockReason || candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'RECITATION') {
    throw new Error('The AI response was blocked.');
  }

  const rawText = (candidate?.content?.parts || [])
    .map((p) => p?.text || '')
    .join('')
    .trim();
  if (!rawText) throw new Error(`Gemini (${model}) returned an empty response.`);
  return JSON.parse(stripJsonFences(rawText));
}

async function callGroqModel({ model, apiKey, schema, textPrompt, temperature, timeoutMs }) {
  const schemaPrompt = `Return strictly valid JSON matching this schema:\n${JSON.stringify(schema)}`;
  const res = await fetchWithAttemptTimeout(
    GROQ_ENDPOINT,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are a structured JSON API. Output valid JSON only, with no markdown fences or extra prose. ${schemaPrompt}`,
          },
          { role: 'user', content: textPrompt },
        ],
      }),
    },
    timeoutMs
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    const err = new Error(`Groq (${model}) HTTP ${res.status}: ${errMsg}`);
    err.status = res.status;
    throw err;
  }

  const rawText = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!rawText) throw new Error(`Groq (${model}) returned an empty response.`);
  return JSON.parse(stripJsonFences(rawText));
}

/**
 * Call the 5-step Gemini + Groq failover chain with strict JSON output.
 */
export async function generateJson(
  schema,
  parts,
  { temperature = 0.25, timeoutMs = DEFAULT_ATTEMPT_TIMEOUT_MS } = {}
) {
  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();

  const normalized = normalizeParts(parts);
  const multimodal = hasInlineMedia(normalized);
  const textPrompt = extractTextPrompt(normalized);

  const steps = AI_FAILOVER_CHAIN.filter((step) => {
    if (step.provider === 'gemini') return Boolean(geminiKey);
    if (step.provider === 'groq') return Boolean(groqKey) && !multimodal;
    return false;
  });

  if (!steps.length) {
    throw new Error(
      describeAiError(new Error('No API keys configured (VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY)'))
    );
  }

  let lastError = null;

  for (const step of steps) {
    try {
      if (step.provider === 'gemini') {
        return await callGeminiModel({
          model: step.model,
          apiKey: geminiKey,
          schema,
          parts: normalized,
          timeoutMs,
        });
      }
      return await callGroqModel({
        model: step.model,
        apiKey: groqKey,
        schema,
        textPrompt,
        temperature,
        timeoutMs,
      });
    } catch (err) {
      lastError = err;
      console.warn(
        `[ai] ${step.provider}:${step.model} failed${err?.status ? ` (HTTP ${err.status})` : ''}: ${
          err?.message || err
        }`
      );
    }
  }

  throw new Error(describeAiError(lastError));
}

/** Read a File/Blob into the `{ mimeType, data }` inline part the API expects. */
export function fileToInlineData(file, mimeTypeOverride) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma === -1) {
        reject(new Error('Could not read that file.'));
        return;
      }
      resolve({
        mimeType: mimeTypeOverride || file.type || 'application/octet-stream',
        data: result.slice(comma + 1),
      });
    };
    reader.readAsDataURL(file);
  });
}

/** Test the AI connection across the full failover chain. */
export async function testAiConnection() {
  const status = getAiKeyStatus();
  if (!status.ready) {
    return {
      ok: false,
      provider: null,
      model: null,
      error: 'No API keys configured (VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY)',
    };
  }

  const schema = Schema.object({
    properties: { pong: Schema.string() },
    required: ['pong'],
  });

  try {
    const res = await generateJson(schema, 'Reply with JSON: {"pong":"ok"}', {
      temperature: 0,
      timeoutMs: 12000,
    });
    return { ok: res?.pong === 'ok', provider: 'cascade', model: AI_MODEL_ID, error: null };
  } catch (err) {
    return {
      ok: false,
      provider: 'cascade',
      model: AI_MODEL_ID,
      error: String(err?.message || err).slice(0, 200),
    };
  }
}