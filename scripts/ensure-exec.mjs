#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Sync MediaPipe FaceLandmarker WASM & JS assets into public/mediapipe-wasm
const mpSrc = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const mpDst = path.join(rootDir, 'public', 'mediapipe-wasm');
try {
  if (fs.existsSync(mpSrc)) {
    fs.mkdirSync(mpDst, { recursive: true });
    for (const file of fs.readdirSync(mpSrc)) {
      const srcFile = path.join(mpSrc, file);
      const dstFile = path.join(mpDst, file);
      const srcStat = fs.statSync(srcFile);
      const dstStat = fs.existsSync(dstFile) ? fs.statSync(dstFile) : null;
      if (!dstStat || dstStat.size !== srcStat.size) {
        fs.copyFileSync(srcFile, dstFile);
      }
    }
  }
} catch {
  // Best-effort asset sync
}

if (process.platform === 'win32') {
  process.exit(0);
}

const executables = [
  'bin/tantra.mjs',
  'scripts/install-cli.sh',
  'scripts/build-desktop.mjs',
  'scripts/ensure-exec.mjs',
];

for (const rel of executables) {
  const fullPath = path.join(rootDir, rel);
  try {
    if (fs.existsSync(fullPath)) {
      fs.chmodSync(fullPath, 0o755);
    }
  } catch {
    // Best-effort permission fix
  }
}
