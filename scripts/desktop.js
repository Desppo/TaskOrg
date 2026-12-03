// Builds the web bundle and opens TaskOrg desktop with Electron (development use).
// Pass --skip-build to reuse the existing dist/web export.
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

if (!process.argv.includes('--skip-build')) {
  const expoCli = require.resolve('expo/bin/cli');
  const exported = spawnSync(process.execPath, [expoCli, 'export', '--platform', 'web', '--output-dir', 'dist/web'], { cwd: root, stdio: 'inherit' });
  if (exported.error) throw exported.error;
  if (exported.status !== 0) process.exit(exported.status ?? 1);
}

const env = { ...process.env };
// Electron-based editors (VS Code) export this to child processes; it would start Electron as plain Node.
delete env.ELECTRON_RUN_AS_NODE;

const electron = require('electron');
const child = spawn(electron, [path.join(root, 'desktop')], { cwd: root, env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
