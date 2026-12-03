import { requireDesktopBridge } from './desktop/bridge';

export type SecretKey = 'ai-api-key';

export async function setSecret(key: SecretKey, value: string): Promise<void> {
  await requireDesktopBridge().secrets.set(key, value);
}

// On desktop, stored secrets stay inside the main process and are never returned to the renderer.
export async function getSecret(_key: SecretKey): Promise<string | null> {
  return null;
}

export async function hasSecret(key: SecretKey): Promise<boolean> {
  return requireDesktopBridge().secrets.has(key);
}

export async function deleteSecret(key: SecretKey): Promise<void> {
  await requireDesktopBridge().secrets.remove(key);
}
