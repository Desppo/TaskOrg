import type { AIHttpResponse, AIHttpSpec } from '@/ai/types';
import { getSecret } from './secure-storage';

export interface AITransportOptions {
  apiKeyOverride?: string;
  timeoutMs?: number;
}

export async function sendAIRequest(
  spec: AIHttpSpec,
  options: AITransportOptions = {},
): Promise<AIHttpResponse> {
  const headers: Record<string, string> = { ...spec.headers };
  if (spec.authHeaderName) {
    const apiKey = options.apiKeyOverride?.trim() || (await getSecret('ai-api-key'));
    if (apiKey) {
      headers[spec.authHeaderName] = `${spec.authHeaderPrefix}${apiKey}`;
    }
  }

  const timeoutMs = options.timeoutMs ?? 45_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(spec.url, {
      method: 'POST',
      headers,
      body: spec.body,
      signal: controller.signal,
    });
    const bodyText = await response.text();
    return { status: response.status, ok: response.ok, bodyText };
  } finally {
    clearTimeout(timer);
  }
}
