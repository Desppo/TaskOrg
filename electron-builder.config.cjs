// Desktop packaging (run through `npm run build:desktop`). The Electron app lives
// in desktop/ with its own package.json, so none of the React Native dependencies
// are shipped; the UI is the prebuilt web export from dist/web.
const { version } = require('./package.json');

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'com.taskorg.desktop',
  productName: 'TaskOrg',
  directories: { app: 'desktop', output: 'dist/desktop' },
  extraMetadata: { version },
  files: ['main.cjs', 'preload.cjs', 'database.cjs', 'secrets.cjs', 'package.json'],
  extraResources: [{ from: 'dist/web', to: 'renderer' }],
  // The desktop app has no npm dependencies (SQLite is node:sqlite). Returning false
  // stops electron-builder from falling back to the root node_modules, which would
  // otherwise ship all of React Native inside the installer.
  beforeBuild: async () => false,
  // The UI is Spanish/English; other Chromium locale packs only add size.
  electronLanguages: ['es', 'en-US'],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'assets/icon.png',
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'TaskOrg',
    // Keep %APPDATA%\TaskOrg (the database) when uninstalling or updating.
    deleteAppDataOnUninstall: false,
    artifactName: 'TaskOrg-${version}-windows-setup.${ext}',
  },
  mac: {
    target: 'dmg',
    category: 'public.app-category.productivity',
    icon: 'assets/icon.png',
    artifactName: 'TaskOrg-${version}-mac.${ext}',
  },
  linux: {
    target: 'AppImage',
    category: 'Office',
    icon: 'assets/icon.png',
    artifactName: 'TaskOrg-${version}-linux.${ext}',
  },
  publish: null,
};
