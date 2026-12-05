/**
 * Unified provider-agnostic AI client (5-step failover cascade).
 *
 * API keys are administrator-managed and read strictly from deployment
 * environment variables: `VITE_GEMINI_API_KEY` and `VITE_GROQ_API_KEY`.
 * Either key can be present on its own; the cascade simply skips providers
 * whose key is not configured.
 *
 * Failover order on 429 / 503 / 404 / timeout (25s per attempt):
 *   1. Primary:        gemini-2.5-flash
 *   2. Primary:        openai/gpt-oss-120b
 *   3. Fast backup:    gemini-3.5-flash-lite
 *   4. Secondary:      llama-3.3-70b-versatile
 *   5. Ultra-fast:     openai/gpt-oss-20b
 */

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export const AI_MODEL_ID = 'gemini-2.5-flash';
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 25000;

export const AI_FAILOVER_CHAIN = [
  { provider: 'gemini', model: 'gemini-2.5-flash', label: 'Primary' },
  { provider: 'groq', model: 'openai/gpt-oss-120b', label: 'Primary' },
  { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Fast Backup' },
  { provider: 'groq', model: 'llama-3.3-70b-versatile', label: 'Secondary Backup' },
  { provider: 'groq', model: 'openai/gpt-oss-20b', label: 'Ultra-Fast Backup' },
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

function safeEnv(key) {
  try {
    return String(import.meta?.env?.[key] || '').trim();
  } catch {
    return '';
  }
}

export function getEnvGeminiApiKey() {
  return safeEnv('VITE_GEMINI_API_KEY');
}
export function getGeminiApiKey() {
  return getEnvGeminiApiKey();
}

export function getEnvGroqApiKey() {
  return safeEnv('VITE_GROQ_API_KEY');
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
    // Either provider is enough to run the cascade.
    ready: hasGemini || hasGroq,
    geminiSource: hasGemini ? 'env' : 'missing',
    groqSource: hasGroq ? 'env' : 'missing',
  };
}

export function describeAiError(err) {
  const message = String(err?.message || '');
  const status = err?.status;
  if (/api.?key|permission|401|403|unauthor/i.test(message) || status === 401 || status === 403) {
    return `Auth error (${status || '401/403'}) — check VITE_GEMINI_API_KEY / VITE_GROQ_API_KEY`;
  }
  if (/quota|429|503|overload|rate.?limit|high.?demand/i.test(message) || status === 429 || status === 503) {
    return `Rate limited (${status || '429/503'}) — retrying backup`;
  }
  if (/blocked|safety|finish.?reason|recitation/i.test(message)) {
    return 'Response blocked by safety filters. Try again in a moment.';
  }
  if (/too large|payload|413|exceeds/i.test(message) || status === 413) {
    return 'Payload too large (413) — try a smaller image/PDF or split the plan.';
  }
  if (status && status >= 500) {
    return `Provider error (${status}) — retrying backup`;
  }
  return message.slice(0, 120) || 'AI features are temporarily unavailable.';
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

async function callGeminiModel({ model, apiKey, schema, parts, temperature, timeoutMs }) {
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithAttemptTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature,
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
 * Failover is silent on 429 / 503 / 404 / timeouts / transient parse errors.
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
    throw new Error('AI features are temporarily unavailable.');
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
          temperature,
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
      // Keep the UI copy clean, but leave a diagnosable breadcrumb for each
      // failed hop so a bad model id or missing key is visible in devtools.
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

/** Test the AI connection by pinging the first available provider with a 1-token request. */
export async function testAiConnection() {
  const status = getAiKeyStatus();
  if (!status.ready) {
    return { ok: false, provider: null, model: null, error: 'No API keys configured (VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY)' };
  }

  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();

  const chain = AI_FAILOVER_CHAIN.filter((step) => {
    if (step.provider === 'gemini') return Boolean(geminiKey);
    if (step.provider === 'groq') return Boolean(groqKey);
    return false;
  });

  if (!chain.length) {
    return { ok: false, provider: null, model: null, error: 'No available provider for configured keys' };
  }

  const step = chain[0];
  const timeoutMs = 10000;
  const schema = { type: 'OBJECT', properties: { pong: { type: 'STRING' } }, required: ['pong'] };

  try {
    if (step.provider === 'gemini') {
      const res = await callGeminiModel({
        model: step.model,
        apiKey: geminiKey,
        schema,
        parts: [{ text: 'Reply with JSON: {"pong":"ok"}' }],
        temperature: 0,
        timeoutMs,
      });
      return { ok: true, provider: 'gemini', model: step.model, error: null };
    } else {
      const res = await callGroqModel({
        model: step.model,
        apiKey: groqKey,
        schema,
        textPrompt: 'Reply with JSON: {"pong":"ok"}',
        temperature: 0,
        timeoutMs,
      });
      return { ok: true, provider: 'groq', model: step.model, error: null };
    }
  } catch (err) {
    return { ok: false, provider: step.provider, model: step.model, error: String(err?.message || err).slice(0, 200) };
  }
}
