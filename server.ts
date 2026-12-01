import { GoogleGenAI } from '@google/genai';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

type ProviderId = 'gemini' | 'claude' | 'openai' | 'compatible';
type TestStage = 'config' | 'auth' | 'model' | 'quota' | 'format' | 'network' | 'ok';

interface CoachProxyBody {
  provider: ProviderId;
  base: string;
  key: string;
  model: string;
  system: string;
  user: string;
  schema: Record<string, unknown>;
}

interface CoachTestBody {
  provider: ProviderId;
  base: string;
  key: string;
  model: string;
}

const PROVIDER_NAMES: Record<ProviderId, string> = {
  gemini: 'Gemini',
  claude: 'Claude',
  openai: 'ChatGPT',
  compatible: 'your AI server',
};

const DEFAULT_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function extractErrorDetail(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText);
    if (typeof parsed?.error?.message === 'string') return parsed.error.message;
    if (typeof parsed?.message === 'string') return parsed.message;
    if (typeof parsed?.error === 'string') return parsed.error;
  } catch {
    // ignore non-JSON bodies
  }
  return bodyText.trim();
}

function parseSdkError(err: unknown): { status: number; detail: string } {
  const anyErr = err as { status?: unknown; message?: unknown } | null;
  let status = typeof anyErr?.status === 'number' ? anyErr.status : 0;
  const rawMsg = err instanceof Error ? err.message : String(err);
  let detail = rawMsg;

  const jsonStart = rawMsg.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(rawMsg.slice(jsonStart));
      if (typeof parsed?.error?.code === 'number' && !status) {
        status = parsed.error.code;
      }
      if (typeof parsed?.error?.message === 'string') {
        detail = parsed.error.message;
      }
    } catch {
      // keep rawMsg
    }
  }
  return { status, detail };
}

function classifyProviderError(
  provider: ProviderId,
  model: string,
  status: number,
  rawDetail: string
): { stage: TestStage; message: string; detail: string } {
  const who = PROVIDER_NAMES[provider] || 'AI';
  const detail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 240);
  const low = detail.toLowerCase();

  if (
    (status === 400 && (low.includes('api key') || low.includes('api_key') || low.includes('invalid_argument') && low.includes('key'))) ||
    status === 401 ||
    status === 403
  ) {
    return {
      stage: 'auth',
      message: `${who} rejected the API key. Check that the full key was copied without extra spaces and has access enabled.`,
      detail,
    };
  }
  if (status === 404 || low.includes('not found') || low.includes('is not supported for generatecontent')) {
    return {
      stage: 'model',
      message: `${who} doesn't recognize or allow the model "${model}". Try a supported model name in Settings.`,
      detail,
    };
  }
  if (status === 429 || low.includes('resource_exhausted') || low.includes('quota')) {
    return {
      stage: 'quota',
      message: `${who}'s quota or rate limit was reached (or this model requires a billing-enabled key).`,
      detail,
    };
  }
  if (status === 400) {
    return {
      stage: 'format',
      message: `${who} rejected the request format for "${model}".`,
      detail,
    };
  }
  if (status >= 500 && status <= 599) {
    return {
      stage: 'network',
      message: `${who} is having a temporary server issue (${status}). Try again shortly.`,
      detail,
    };
  }
  return {
    stage: 'network',
    message: status
      ? `${who} returned an error (${status}).`
      : `Could not reach ${who}. Check your internet connection or server URL.`,
    detail,
  };
}

function httpErrorMessage(provider: ProviderId, model: string, status: number, bodyText: string): string {
  const detail = extractErrorDetail(bodyText);
  const info = classifyProviderError(provider, model, status, detail);
  return info.detail ? `${info.message} (${info.detail})` : info.message;
}

function createGeminiClient(key: string, base: string): GoogleGenAI {
  const trimmedBase = base.trim().replace(/\/+$/, '');
  const useDefaultBase = !trimmedBase || trimmedBase === DEFAULT_GEMINI_BASE;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
      ...(useDefaultBase ? {} : { baseUrl: trimmedBase.replace(/\/v1(beta|alpha)?$/, '') }),
    },
  });
}

const PREFERRED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-4-neon',
  'gemini-2.5-pro',
];

async function listGeminiModels(
  base: string,
  key: string
): Promise<{ ok: boolean; status: number; models: string[]; detail?: string }> {
  const listUrl = `${base.replace(/\/+$/, '')}/models?pageSize=50`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const resp = await fetch(listUrl, {
      method: 'GET',
      headers: { 'x-goog-api-key': key },
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      return { ok: false, status: resp.status, models: [], detail: extractErrorDetail(text) };
    }
    const parsed = JSON.parse(text) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const names = (parsed.models ?? [])
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods.includes('generateContent')
          : true
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n.startsWith('gemini-') && !n.includes('embedding') && !n.includes('imagen') && !n.includes('tts'));

    names.sort((a, b) => {
      const ia = PREFERRED_GEMINI_MODELS.indexOf(a);
      const ib = PREFERRED_GEMINI_MODELS.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b);
    });

    return { ok: true, status: resp.status, models: names.slice(0, 10) };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      models: [],
      detail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function extractProviderText(provider: ProviderId, v: any): { text?: string; error?: string } {
  const who = PROVIDER_NAMES[provider] || 'AI';
  if (provider === 'claude') {
    const blocks = Array.isArray(v?.content) ? v.content : [];
    const toolUse = blocks.find((b: any) => b?.type === 'tool_use');
    if (toolUse?.input !== undefined) {
      return { text: JSON.stringify(toolUse.input) };
    }
    const text = blocks
      .filter((b: any) => typeof b?.text === 'string')
      .map((b: any) => b.text)
      .join('');
    if (!text.trim()) {
      return { error: `${who} didn't answer in the coach format (${v?.stop_reason || 'no reason'}).` };
    }
    return { text };
  }
  const m = v?.choices?.[0]?.message;
  if (typeof m?.refusal === 'string' && m.refusal.length > 0) {
    return { error: `${who} declined: ${m.refusal}` };
  }
  if (typeof m?.content === 'string') {
    return { text: m.content };
  }
  if (Array.isArray(m?.content)) {
    return {
      text: m.content
        .filter((x: any) => typeof x?.text === 'string')
        .map((x: any) => x.text)
        .join(''),
    };
  }
  return { text: '' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/coach/test', async (req, res) => {
    const body = req.body as Partial<CoachTestBody>;
    const provider = body.provider;
    if (!provider || !['gemini', 'claude', 'openai', 'compatible'].includes(provider)) {
      res.status(400).json({
        ok: false,
        provider: 'gemini',
        model: '',
        stage: 'config',
        message: 'Unknown AI provider.',
      });
      return;
    }
    const base = String(body.base || '').trim().replace(/\/+$/, '');
    const model = String(body.model || '').trim();
    const key = String(body.key || '').trim();

    if (!base.startsWith('https://') && !base.startsWith('http://')) {
      res.status(200).json({
        ok: false,
        provider,
        model,
        stage: 'config',
        message: 'Server address must start with https:// or http://.',
      });
      return;
    }
    if (!model) {
      res.status(200).json({
        ok: false,
        provider,
        model,
        stage: 'config',
        message: 'Enter a model name first.',
      });
      return;
    }
    if (provider !== 'compatible' && !key) {
      res.status(200).json({
        ok: false,
        provider,
        model,
        stage: 'config',
        message: `Paste your ${PROVIDER_NAMES[provider]} API key first.`,
      });
      return;
    }

    const started = Date.now();

    if (provider === 'gemini') {
      const listRes = await listGeminiModels(base, key);
      if (!listRes.ok && (listRes.status === 400 || listRes.status === 401 || listRes.status === 403 || listRes.status === 0)) {
        const info = classifyProviderError('gemini', model, listRes.status, listRes.detail || '');
        res.status(200).json({
          ok: false,
          provider,
          model,
          stage: info.stage,
          status: listRes.status || undefined,
          message: info.message,
          detail: info.detail || undefined,
        });
        return;
      }

      try {
        const ai = createGeminiClient(key, base);
        const response = await ai.models.generateContent({
          model,
          contents: 'Reply with JSON: {"ok":true}',
          config: {
            responseMimeType: 'application/json',
            responseJsonSchema: {
              type: 'object',
              properties: { ok: { type: 'boolean' } },
              required: ['ok'],
            },
          },
        });
        const text = (response.text ?? '').trim();
        const latencyMs = Date.now() - started;
        if (!text) {
          res.status(200).json({
            ok: false,
            provider,
            model,
            stage: 'format',
            message: 'Gemini responded, but returned empty output.',
            availableModels: listRes.models.length > 0 ? listRes.models : undefined,
          });
          return;
        }
        res.status(200).json({
          ok: true,
          provider,
          model,
          stage: 'ok',
          status: 200,
          latencyMs,
          message: `Connected to Gemini (${model}) in ${latencyMs} ms.`,
          availableModels: listRes.models.length > 0 ? listRes.models : undefined,
        });
      } catch (err) {
        const parsed = parseSdkError(err);
        const info = classifyProviderError('gemini', model, parsed.status, parsed.detail);
        res.status(200).json({
          ok: false,
          provider,
          model,
          stage: info.stage,
          status: parsed.status || undefined,
          message: info.message,
          detail: info.detail || undefined,
          availableModels: listRes.models.length > 0 ? listRes.models : undefined,
        });
      }
      return;
    }

    // Claude / OpenAI / Compatible test
    let url = '';
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    let payload: unknown;

    if (provider === 'claude') {
      url = `${base}/v1/messages`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      payload = {
        model,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Reply with ok.' }],
      };
    } else {
      url = `${base}/chat/completions`;
      if (key) headers['authorization'] = `Bearer ${key}`;
      payload = {
        model,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Reply with ok.' }],
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const upstream = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const text = await upstream.text();
      const latencyMs = Date.now() - started;

      if (!upstream.ok) {
        const info = classifyProviderError(provider, model, upstream.status, extractErrorDetail(text));
        res.status(200).json({
          ok: false,
          provider,
          model,
          stage: info.stage,
          status: upstream.status,
          message: info.message,
          detail: info.detail || undefined,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        provider,
        model,
        stage: 'ok',
        status: upstream.status,
        latencyMs,
        message: `Connected to ${PROVIDER_NAMES[provider]} (${model}) in ${latencyMs} ms.`,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      const info = classifyProviderError(provider, model, 0, detail);
      res.status(200).json({
        ok: false,
        provider,
        model,
        stage: info.stage,
        message: info.message,
        detail: info.detail || undefined,
      });
    }
  });

  app.post('/api/coach/generate', async (req, res) => {
    const body = req.body as Partial<CoachProxyBody>;
    const provider = body.provider;
    if (!provider || !['gemini', 'claude', 'openai', 'compatible'].includes(provider)) {
      res.status(400).json({ error: 'Unknown AI provider.' });
      return;
    }
    const base = String(body.base || '').trim().replace(/\/+$/, '');
    const model = String(body.model || '').trim();
    const key = String(body.key || '').trim();
    const system = String(body.system || '');
    const user = String(body.user || '');
    const schema = body.schema ?? {};

    if (!base.startsWith('https://') && !base.startsWith('http://')) {
      res.status(400).json({ error: 'Server address must start with https:// or http://.' });
      return;
    }
    if (!model) {
      res.status(400).json({ error: 'Missing model name in Settings.' });
      return;
    }

    if (provider === 'gemini') {
      try {
        const ai = createGeminiClient(key, base);
        const response = await ai.models.generateContent({
          model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
          },
        });
        const blockReason = response.promptFeedback?.blockReason;
        if (typeof blockReason === 'string' && blockReason) {
          res.status(502).json({ error: `Gemini declined to answer (${blockReason}).` });
          return;
        }
        const text = (response.text ?? '').trim();
        if (!text) {
          res.status(502).json({ error: 'Gemini returned nothing. Try again.' });
          return;
        }
        res.json({ text });
      } catch (err) {
        const parsed = parseSdkError(err);
        const info = classifyProviderError('gemini', model, parsed.status, parsed.detail);
        res.status(502).json({
          error: info.detail ? `${info.message} (${info.detail})` : info.message,
        });
      }
      return;
    }

    let url = '';
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    let payload: unknown;

    if (provider === 'claude') {
      url = `${base}/v1/messages`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      payload = {
        model,
        max_tokens: 2048,
        system,
        messages: [{ role: 'user', content: user }],
        tools: [
          {
            name: 'coach_reply',
            description: 'Give the lifter your summary and suggestions.',
            input_schema: schema,
          },
        ],
        tool_choice: { type: 'tool', name: 'coach_reply' },
      };
    } else if (provider === 'openai') {
      url = `${base}/chat/completions`;
      headers['authorization'] = `Bearer ${key}`;
      payload = {
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'coach_reply', schema, strict: false },
        },
      };
    } else {
      url = `${base}/chat/completions`;
      if (key) headers['authorization'] = `Bearer ${key}`;
      payload = {
        model,
        messages: [
          {
            role: 'system',
            content: `${system}\n\nAnswer with one JSON object only, matching this JSON Schema:\n${JSON.stringify(schema)}`,
          },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
      };
    }

    const who = PROVIDER_NAMES[provider];
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90_000);
      const upstream = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await upstream.text();
      if (upstream.status !== 200) {
        res.status(502).json({ error: httpErrorMessage(provider, model, upstream.status, text) });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        res.status(502).json({ error: `Unexpected answer from ${who} (${String(err)})` });
        return;
      }

      const extracted = extractProviderText(provider, parsed);
      if (extracted.error) {
        res.status(502).json({ error: extracted.error });
        return;
      }
      if (!extracted.text || !extracted.text.trim()) {
        res.status(502).json({ error: `${who} returned nothing. Try again.` });
        return;
      }
      res.json({ text: extracted.text });
    } catch (err) {
      res.status(502).json({ error: `Couldn't reach ${who}. Are you online? (${String(err)})` });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lift Buddy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
