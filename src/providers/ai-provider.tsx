import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import Storage from 'expo-sqlite/kv-store';
import { buildConnectionTestPrompt } from '@/ai/prompts';
import {
  buildProviderHttpRequest,
  DEFAULT_AI_SETTINGS,
  parseProviderHttpResponse,
  PROVIDER_DEFAULTS,
  providerRequiresApiKey,
} from '@/ai/providers';
import type { AIProviderId, AISettings } from '@/ai/types';
import { extractJsonObject } from '@/ai/validator';
import { sendAIRequest } from '@/platform/ai-transport';
import { deleteSecret, hasSecret, setSecret } from '@/platform/secure-storage';
import { useLanguage } from './language-provider';

const AI_SETTINGS_KEY = 'taskorg.ai.settings';

function parseStoredSettings(raw: string | null): AISettings {
  if (!raw) return DEFAULT_AI_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    const provider: AIProviderId =
      parsed.provider && parsed.provider in PROVIDER_DEFAULTS ? parsed.provider : DEFAULT_AI_SETTINGS.provider;
    const defaults = PROVIDER_DEFAULTS[provider];
    return {
      enabled: Boolean(parsed.enabled),
      provider,
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : defaults.model,
      baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl.trim() : defaults.baseUrl,
      includeContext: parsed.includeContext !== false,
    };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export interface AIContextValue {
  settings: AISettings;
  ready: boolean;
  hasApiKey: boolean;
  isConfigured: boolean;
  updateSettings: (patch: Partial<AISettings>) => void;
  setProvider: (provider: AIProviderId) => void;
  saveApiKey: (apiKey: string) => Promise<void>;
  clearApiKey: () => Promise<void>;
  complete: (
    systemPrompt: string,
    userPrompt: string,
    options?: { maxTokens?: number; expectJson?: boolean; timeoutMs?: number },
  ) => Promise<string>;
  testConnection: (override?: { settings?: AISettings; apiKey?: string }) => Promise<void>;
}

const AIContext = createContext<AIContextValue | null>(null);

export function AISettingsProvider({ children }: { children: ReactNode }) {
  const { language } = useLanguage();
  const [settings, setSettings] = useState<AISettings>(DEFAULT_AI_SETTINGS);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      Storage.getItem(AI_SETTINGS_KEY).catch(() => null),
      hasSecret('ai-api-key').catch(() => false),
    ])
      .then(([rawSettings, keyExists]) => {
        if (!active) return;
        setSettings(parseStoredSettings(rawSettings));
        setHasApiKey(keyExists);
      })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const updateSettings = useCallback((patch: Partial<AISettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      void Storage.setItem(AI_SETTINGS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const setProvider = useCallback((provider: AIProviderId) => {
    const defaults = PROVIDER_DEFAULTS[provider];
    setSettings((current) => {
      const next: AISettings = {
        ...current,
        provider,
        model: defaults.model,
        baseUrl: defaults.baseUrl,
      };
      void Storage.setItem(AI_SETTINGS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const saveApiKey = useCallback(async (apiKey: string) => {
    const clean = apiKey.trim();
    if (!clean) return;
    await setSecret('ai-api-key', clean);
    setHasApiKey(true);
  }, []);

  const clearApiKey = useCallback(async () => {
    await deleteSecret('ai-api-key');
    setHasApiKey(false);
  }, []);

  const complete = useCallback(
    async (
      systemPrompt: string,
      userPrompt: string,
      options: { maxTokens?: number; expectJson?: boolean; timeoutMs?: number } = {},
    ): Promise<string> => {
      if (providerRequiresApiKey(settings.provider) && !hasApiKey) {
        throw new Error('Missing API key for the selected AI provider.');
      }
      const spec = buildProviderHttpRequest(settings, systemPrompt, userPrompt, {
        maxTokens: options.maxTokens,
        expectJson: options.expectJson,
      });
      const response = await sendAIRequest(spec, { timeoutMs: options.timeoutMs });
      return parseProviderHttpResponse(settings.provider, response);
    },
    [settings, hasApiKey],
  );

  const testConnection = useCallback(
    async (override?: { settings?: AISettings; apiKey?: string }) => {
      const activeSettings = override?.settings ?? settings;
      const overrideKey = override?.apiKey?.trim();
      if (providerRequiresApiKey(activeSettings.provider) && !hasApiKey && !overrideKey) {
        throw new Error('Missing API key for the selected AI provider.');
      }
      const prompt = buildConnectionTestPrompt(language);
      const spec = buildProviderHttpRequest(activeSettings, prompt.system, prompt.user, {
        maxTokens: 128,
        expectJson: true,
      });
      const response = await sendAIRequest(spec, {
        apiKeyOverride: overrideKey || undefined,
        timeoutMs: 25_000,
      });
      const text = parseProviderHttpResponse(activeSettings.provider, response);
      extractJsonObject(text);
    },
    [settings, hasApiKey, language],
  );

  const isConfigured = settings.enabled && (hasApiKey || !providerRequiresApiKey(settings.provider));

  const value = useMemo<AIContextValue>(
    () => ({
      settings,
      ready,
      hasApiKey,
      isConfigured,
      updateSettings,
      setProvider,
      saveApiKey,
      clearApiKey,
      complete,
      testConnection,
    }),
    [settings, ready, hasApiKey, isConfigured, updateSettings, setProvider, saveApiKey, clearApiKey, complete, testConnection],
  );

  return <AIContext.Provider value={value}>{children}</AIContext.Provider>;
}

export function useAI(): AIContextValue {
  const ctx = useContext(AIContext);
  if (!ctx) throw new Error('useAI must be used within AISettingsProvider');
  return ctx;
}
