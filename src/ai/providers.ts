import type { AIHttpResponse, AIHttpSpec, AIProviderId, AISettings } from './types';

export const PROVIDER_DEFAULTS: Record<AIProviderId, { model: string; baseUrl: string; requiresApiKey: boolean }> = {
  gemini: {
    model: 'gemini-2.5-flash',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    requiresApiKey: true,
  },
  openai: {
    model: 'gpt-4.1-mini',
    baseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
  },
  anthropic: {
    model: 'claude-sonnet-4-20250514',
    baseUrl: 'https://api.anthropic.com/v1',
    requiresApiKey: true,
  },
  ollama: {
    model: 'llama3.1',
    baseUrl: 'http://localhost:11434/v1',
    requiresApiKey: false,
  },
  custom: {
    model: 'gpt-4.1-mini',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
  },
};

export const DEFAULT_AI_SETTINGS: AISettings = {
  enabled: false,
  provider: 'gemini',
  model: PROVIDER_DEFAULTS.gemini.model,
  baseUrl: PROVIDER_DEFAULTS.gemini.baseUrl,
  includeContext: true,
};

export function providerRequiresApiKey(provider: AIProviderId): boolean {
  return PROVIDER_DEFAULTS[provider].requiresApiKey;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return true;
  // Allow LAN private IPs so a phone on the same Wi-Fi can reach Ollama/LM Studio on the user's PC.
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  return false;
}

export function validateEndpointUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid AI endpoint URL.');
  }
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp = parsed.protocol === 'http:' && isPrivateOrLocalHost(parsed.hostname);
  if (!isHttps && !isLocalHttp) {
    throw new Error('AI endpoints must use HTTPS (or HTTP only on localhost / private LAN for local models).');
  }
  return parsed;
}

function stripTrailingSlashes(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function buildProviderHttpRequest(
  settings: AISettings,
  systemPrompt: string,
  userPrompt: string,
  options: { maxTokens?: number; expectJson?: boolean } = {},
): AIHttpSpec {
  const model = settings.model.trim() || PROVIDER_DEFAULTS[settings.provider].model;
  const baseUrl = stripTrailingSlashes(settings.baseUrl.trim() || PROVIDER_DEFAULTS[settings.provider].baseUrl);
  const maxTokens = options.maxTokens ?? 4096;
  const expectJson = options.expectJson ?? true;

  validateEndpointUrl(baseUrl);

  if (settings.provider === 'gemini') {
    const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
    const payload = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: maxTokens,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    };
    return {
      url,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      authHeaderName: 'x-goog-api-key',
      authHeaderPrefix: '',
    };
  }

  if (settings.provider === 'anthropic') {
    const url = `${baseUrl}/messages`;
    const payload = {
      model,
      max_tokens: maxTokens,
      temperature: 0.3,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    };
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
      authHeaderName: 'x-api-key',
      authHeaderPrefix: '',
    };
  }

  // OpenAI, Ollama and Custom all use OpenAI-compatible Chat Completions API.
  const url = `${baseUrl}/chat/completions`;
  const payload: Record<string, unknown> = {
    model,
    temperature: 0.3,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };
  if (expectJson && settings.provider === 'openai') {
    payload.response_format = { type: 'json_object' };
  }
  return {
    url,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    authHeaderName: 'Authorization',
    authHeaderPrefix: 'Bearer ',
  };
}

function extractApiErrorMessage(bodyText: string, status: number): string {
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim();
    if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
      return parsed.error.message.trim();
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message.trim();
  } catch {
    // Non-JSON error body
  }
  return `HTTP ${status}`;
}

export function parseProviderHttpResponse(provider: AIProviderId, response: AIHttpResponse): string {
  if (!response.ok) {
    throw new Error(extractApiErrorMessage(response.bodyText, response.status));
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.bodyText);
  } catch {
    throw new Error('The AI provider returned a non-JSON response.');
  }

  if (provider === 'gemini') {
    const data = parsed as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!text) throw new Error('Gemini returned an empty response.');
    return text;
  }

  if (provider === 'anthropic') {
    const data = parsed as { content?: Array<{ type?: string; text?: string }> };
    const text = data.content?.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('').trim();
    if (!text) throw new Error('Anthropic returned an empty response.');
    return text;
  }

  // OpenAI-compatible
  const data = parsed as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('The AI model returned an empty response.');
  return text;
}
