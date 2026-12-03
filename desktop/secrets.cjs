const fs = require('node:fs');
const path = require('node:path');

const ALLOWED_KEYS = new Set(['ai-api-key']);

function assertKey(key) {
  if (typeof key !== 'string' || !ALLOWED_KEYS.has(key)) {
    throw new Error(`Unsupported secret key: ${String(key)}`);
  }
}

function createSecretStore(userDataDir, safeStorage) {
  const filePath = path.join(userDataDir, 'secrets.json');

  function readMap() {
    try {
      if (!fs.existsSync(filePath)) return {};
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeMap(data) {
    fs.mkdirSync(userDataDir, { recursive: true });
    const tempPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  }

  function ensureEncryption() {
    if (!safeStorage || typeof safeStorage.isEncryptionAvailable !== 'function' || !safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption is not available on this system.');
    }
  }

  return {
    set(key, value) {
      assertKey(key);
      const clean = String(value ?? '').trim();
      if (!clean) {
        this.remove(key);
        return;
      }
      ensureEncryption();
      const encrypted = safeStorage.encryptString(clean).toString('base64');
      const map = readMap();
      map[key] = encrypted;
      writeMap(map);
    },

    has(key) {
      assertKey(key);
      const map = readMap();
      return typeof map[key] === 'string' && map[key].length > 0;
    },

    get(key) {
      assertKey(key);
      const map = readMap();
      const encoded = map[key];
      if (typeof encoded !== 'string' || encoded.length === 0) return null;
      ensureEncryption();
      return safeStorage.decryptString(Buffer.from(encoded, 'base64'));
    },

    remove(key) {
      assertKey(key);
      const map = readMap();
      if (!(key in map)) return;
      delete map[key];
      writeMap(map);
    },
  };
}

module.exports = { createSecretStore };
