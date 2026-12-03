import * as SecureStore from 'expo-secure-store';

export type SecretKey = 'ai-api-key';

const PREFIX = 'taskorg.secret.';

export async function setSecret(key: SecretKey, value: string): Promise<void> {
  const clean = value.trim();
  if (!clean) {
    await deleteSecret(key);
    return;
  }
  await SecureStore.setItemAsync(`${PREFIX}${key}`, clean);
}

export async function getSecret(key: SecretKey): Promise<string | null> {
  return SecureStore.getItemAsync(`${PREFIX}${key}`);
}

export async function hasSecret(key: SecretKey): Promise<boolean> {
  const value = await SecureStore.getItemAsync(`${PREFIX}${key}`);
  return typeof value === 'string' && value.length > 0;
}

export async function deleteSecret(key: SecretKey): Promise<void> {
  await SecureStore.deleteItemAsync(`${PREFIX}${key}`);
}
