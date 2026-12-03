import type { AIHttpResponse, AIHttpSpec } from '@/ai/types';
import { requireDesktopBridge } from './desktop/bridge';

export interface AITransportOptions {
  apiKeyOverride?: string;
  timeoutMs?: number;
}

export async function sendAIRequest(
  spec: AIHttpSpec,
  options: AITransportOptions = {},
): Promise<AIHttpResponse> {
  return requireDesktopBridge().ai.request({
    url: spec.url,
    headers: spec.headers,
    body: spec.body,
    authHeaderName: spec.authHeaderName,
    authHeaderPrefix: spec.authHeaderPrefix,
    apiKeyOverride: options.apiKeyOverride,
    timeoutMs: options.timeoutMs ?? 45_000,
  });
}
