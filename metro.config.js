const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The web bundle only runs inside the Electron desktop app (desktop/). There,
// SQLite lives in the main process, so these modules replace expo-sqlite's web
// implementation. Android and iOS keep using expo-sqlite unchanged.
const desktopModules = {
  'expo-sqlite': path.resolve(__dirname, 'src/platform/desktop/expo-sqlite.tsx'),
  'expo-sqlite/kv-store': path.resolve(__dirname, 'src/platform/desktop/kv-store.ts'),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && Object.prototype.hasOwnProperty.call(desktopModules, moduleName)) {
    return { type: 'sourceFile', filePath: desktopModules[moduleName] };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
