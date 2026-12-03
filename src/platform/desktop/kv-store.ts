// Desktop (web build) stand-in for `expo-sqlite/kv-store`, wired in by metro.config.js.
// Language and theme preferences live in the window's persistent localStorage.

function storage(): { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const KeyValueStore = {
  async getItem(key: string): Promise<string | null> {
    return storage()?.getItem(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    storage()?.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    storage()?.removeItem(key);
  },
  getItemSync(key: string): string | null {
    return storage()?.getItem(key) ?? null;
  },
  setItemSync(key: string, value: string): void {
    storage()?.setItem(key, value);
  },
};

export default KeyValueStore;
