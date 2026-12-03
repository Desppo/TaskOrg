// Builds the desktop installer for the current OS (Windows: NSIS .exe) and copies it to releases/.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'dist', 'desktop');
const releaseDir = path.join(root, 'releases');

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run([require.resolve('expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', 'dist/web']);

fs.rmSync(outputDir, { recursive: true, force: true });
run([require.resolve('electron-builder/cli.js'), '--config', 'electron-builder.config.cjs', '--publish', 'never']);

const installers = fs.readdirSync(outputDir).filter((name) => /^TaskOrg-.*\.(exe|dmg|AppImage)$/.test(name));
if (installers.length === 0) {
  console.error('TaskOrg: electron-builder no generó ningún instalador.');
  process.exit(1);
}

fs.mkdirSync(releaseDir, { recursive: true });
for (const name of installers) {
  const target = path.join(releaseDir, name);
  fs.copyFileSync(path.join(outputDir, name), target);
  const checksum = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex').toUpperCase();
  console.log(`\nInstalador: ${target}`);
  console.log(`SHA-256: ${checksum}`);
}

// Unpacked app, blockmaps and builder logs are only intermediates.
fs.rmSync(outputDir, { recursive: true, force: true });
