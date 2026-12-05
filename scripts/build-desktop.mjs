#!/usr/bin/env node
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { build as esbuildBuild } from 'esbuild';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const OUT_BASE = path.join(ROOT, 'dist-electron');
const RUNTIME_DIR = path.join(OUT_BASE, 'app-runtime');
const ICON_SIZES = [16, 32, 48, 64, 128, 256, 512];

function resolveElectronBinary() {
  const electronPath = require('electron');
  if (typeof electronPath !== 'string' || !fs.existsSync(electronPath)) {
    throw new Error(`Electron binary not found at resolved path: ${String(electronPath)}`);
  }
  return electronPath;
}

function runNodeTool(relScriptPath, args) {
  const fullScript = path.join(ROOT, relScriptPath);
  if (!fs.existsSync(fullScript)) {
    throw new Error(`Missing build tool entry: ${fullScript}`);
  }
  execFileSync(process.execPath, [fullScript, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

function getEphemeralPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close(() => {
        if (!port) reject(new Error('Failed to allocate ephemeral port for smoke test'));
        else resolve(port);
      });
    });
  });
}

async function smokeTestBytenodeServer(electronBinary, runtimeDir, useBytecode) {
  const serverEntry = path.join(runtimeDir, 'server.cjs');
  const serverJsc = path.join(runtimeDir, 'server.jsc');
  const serverBundle = path.join(runtimeDir, 'server.bundle.cjs');

  if (fs.existsSync(serverBundle)) {
    throw new Error(`Temporary server bundle should have been removed: ${serverBundle}`);
  }
  if (!fs.existsSync(serverEntry) || (useBytecode && !fs.existsSync(serverJsc))) {
    throw new Error(`Missing compiled server artifacts in ${runtimeDir}`);
  }

  const smokePort = await getEphemeralPort();
  const smokeDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-bytenode-smoke-'));
  const child = spawn(
    electronBinary,
    [serverEntry, '--port', String(smokePort), '--host', '127.0.0.1'],
    {
      cwd: runtimeDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        TANTRA_APP_DIR: runtimeDir,
        TANTRA_DATA_DIR: smokeDataDir,
        TANTRA_PORT: String(smokePort),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk) => {
    stdout += String(chunk);
  });
  child.stderr?.on('data', (chunk) => {
    stderr += String(chunk);
  });

  const stopChild = () =>
    new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolve();
        return;
      }
      const killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve();
      }, 1500);
      child.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
      try {
        child.kill('SIGTERM');
      } catch {
        clearTimeout(killTimer);
        resolve();
      }
    });

  try {
    const deadline = Date.now() + 15000;
    await new Promise((resolve, reject) => {
      const checkFailure = () => {
        const combined = `${stdout}\n${stderr}`;
        if (/ERR_INVALID_ARG_TYPE|Invalid or incompatible cached data|cachedDataRejected/i.test(combined)) {
          reject(new Error(`Bytenode bytecode load failure:\n${combined}`));
          return true;
        }
        if (child.exitCode !== null || child.signalCode !== null) {
          reject(
            new Error(
              `Smoke server exited prematurely (code=${child.exitCode}, signal=${child.signalCode}):\n${combined}`
            )
          );
          return true;
        }
        return false;
      };

      const poll = () => {
        if (checkFailure()) return;
        const req = http.get(`http://127.0.0.1:${smokePort}/api/bootstrap`, (res) => {
          res.resume();
          if (res.statusCode && res.statusCode < 500) {
            resolve();
            return;
          }
          scheduleNext();
        });
        req.on('error', scheduleNext);
        req.setTimeout(500, () => {
          req.destroy();
          scheduleNext();
        });
      };

      const scheduleNext = () => {
        if (checkFailure()) return;
        if (Date.now() >= deadline) {
          reject(
            new Error(
              `Timed out waiting for bytenode server smoke check on port ${smokePort}.\nstdout: ${stdout}\nstderr: ${stderr}`
            )
          );
          return;
        }
        setTimeout(poll, 120);
      };

      poll();
    });
  } finally {
    await stopChild();
    fs.rmSync(smokeDataDir, { recursive: true, force: true });
  }
}

function writePngWrappedIco(pngPath, icoPath) {
  const pngBytes = fs.readFileSync(pngPath);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(1, 4); // count: 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(0, 0); // width (0 => 256px+)
  entry.writeUInt8(0, 1); // height (0 => 256px+)
  entry.writeUInt8(0, 2); // palette colors
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBytes.length, 8);
  entry.writeUInt32LE(22, 12); // image data offset (6 + 16)

  fs.mkdirSync(path.dirname(icoPath), { recursive: true });
  fs.writeFileSync(icoPath, Buffer.concat([header, entry, pngBytes]));
}

function ensureDesktopIcons() {
  const buildDir = path.join(ROOT, 'build');
  const srcIcon = path.join(buildDir, 'icon.png');
  const fallbackLogo = path.join(ROOT, 'public', 'assets', 'aistudio', 'logo_dfc8bc7e.png');
  fs.mkdirSync(buildDir, { recursive: true });

  if (!fs.existsSync(fallbackLogo) && !fs.existsSync(srcIcon)) {
    throw new Error('Missing build/icon.png and fallback logo_dfc8bc7e.png');
  }

  let refreshed = false;
  if (fs.existsSync(fallbackLogo)) {
    const srcStat = fs.statSync(fallbackLogo);
    const dstStat = fs.existsSync(srcIcon) ? fs.statSync(srcIcon) : null;
    if (!dstStat || dstStat.size !== srcStat.size || srcStat.mtimeMs > dstStat.mtimeMs) {
      fs.copyFileSync(fallbackLogo, srcIcon);
      refreshed = true;
    }
  }

  const iconsDir = path.join(buildDir, 'icons');
  fs.mkdirSync(iconsDir, { recursive: true });
  const hasConvert =
    process.platform !== 'win32' &&
    spawnSync('convert', ['-version'], { stdio: 'ignore' }).status === 0;

  for (const size of ICON_SIZES) {
    const outPng = path.join(iconsDir, `${size}x${size}.png`);
    if (hasConvert) {
      const res = spawnSync(
        'convert',
        [
          srcIcon,
          '-background',
          'none',
          '-gravity',
          'center',
          '-resize',
          `${size}x${size}`,
          '-extent',
          `${size}x${size}`,
          outPng,
        ],
        { stdio: 'ignore' }
      );
      if (res.status === 0) continue;
    }
    if (size === 256 || size === 512) {
      fs.copyFileSync(srcIcon, outPng);
    }
  }

  const icoPath = path.join(buildDir, 'icon.ico');
  if (refreshed || !fs.existsSync(icoPath)) {
    const icon256 = path.join(iconsDir, '256x256.png');
    writePngWrappedIco(fs.existsSync(icon256) ? icon256 : srcIcon, icoPath);
  }
}

const electronBinary = resolveElectronBinary();

console.log('[1/5] Building frontend bundle with Vite...');
runNodeTool(path.join('node_modules', 'vite', 'bin', 'vite.js'), ['build']);

console.log('[2/5] Preparing desktop icons & Electron app-runtime...');
ensureDesktopIcons();
fs.rmSync(RUNTIME_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(RUNTIME_DIR, 'public', 'assets', 'aistudio'), { recursive: true });
fs.mkdirSync(path.join(RUNTIME_DIR, 'public', 'mediapipe-wasm'), { recursive: true });

console.log('[3/5] Bundling server.ts for Electron runtime...');
const serverBundlePath = path.join(RUNTIME_DIR, 'server.bundle.cjs');
const serverJscPath = path.join(RUNTIME_DIR, 'server.jsc');
const serverLoaderPath = path.join(RUNTIME_DIR, 'server.cjs');
const compileHelperPath = path.join(OUT_BASE, 'bytenode-compile.cjs');

await esbuildBuild({
  entryPoints: [path.join(ROOT, 'server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: true,
  keepNames: true,
  outfile: serverBundlePath,
  external: ['vite'],
  logLevel: 'info',
});

const bytenodeProbe = spawnSync(
  electronBinary,
  [
    '-e',
    "const b=require('bytenode');const buf=b.compileCode('module.exports=42');b.runBytecode(buf);",
  ],
  {
    cwd: ROOT,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'pipe',
  }
);
const useBytecode = bytenodeProbe.status === 0;

if (useBytecode) {
  fs.writeFileSync(
    compileHelperPath,
    [
      "'use strict';",
      "const path = require('node:path');",
      "const bytenode = require('bytenode');",
      'const [inputFile, outputFile] = process.argv.slice(2);',
      'Promise.resolve(',
      '  bytenode.compileFile({',
      '    filename: path.resolve(inputFile),',
      '    output: path.resolve(outputFile),',
      '    compileAsModule: true,',
      '  })',
      ').catch((err) => {',
      '  console.error(err);',
      '  process.exit(1);',
      '});',
    ].join('\n')
  );

  try {
    execFileSync(electronBinary, [compileHelperPath, serverBundlePath, serverJscPath], {
      cwd: ROOT,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
      },
      stdio: 'inherit',
    });
  } finally {
    fs.rmSync(compileHelperPath, { force: true });
    fs.rmSync(serverBundlePath, { force: true });
  }

  await esbuildBuild({
    stdin: {
      contents: "require('bytenode');\nrequire('./server.jsc');\n",
      resolveDir: ROOT,
      sourcefile: 'server-loader.cjs',
      loader: 'js',
    },
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    minify: true,
    outfile: serverLoaderPath,
    external: ['./server.jsc', 'electron'],
    logLevel: 'info',
  });
} else {
  console.log(
    '[3/5] Note: Electron V8 runtime does not support bytenode v2 header format; using minified server.cjs bundle directly.'
  );
  fs.renameSync(serverBundlePath, serverLoaderPath);
}

console.log('[4/5] Copying minimal dist, icons, and MediaPipe WASM...');
const runtimeDistDir = path.join(RUNTIME_DIR, 'dist');
fs.cpSync(path.join(ROOT, 'dist'), runtimeDistDir, { recursive: true });

// server.ts serves /mediapipe-wasm from app-runtime/public/mediapipe-wasm with strict WASM MIME types;
// remove the duplicate copy Vite emitted into dist/mediapipe-wasm (~29 MB saved).
fs.rmSync(path.join(runtimeDistDir, 'mediapipe-wasm'), { recursive: true, force: true });

// Keep only the runtime logo in dist/assets/aistudio (strip any stray unreferenced screenshots).
const runtimeAistudioAssetsDir = path.join(runtimeDistDir, 'assets', 'aistudio');
if (fs.existsSync(runtimeAistudioAssetsDir)) {
  for (const file of fs.readdirSync(runtimeAistudioAssetsDir)) {
    if (file !== 'logo_dfc8bc7e.png') {
      fs.rmSync(path.join(runtimeAistudioAssetsDir, file), { recursive: true, force: true });
    }
  }
}

const userPngIcon = path.join(ROOT, 'build', 'icon.png');
if (fs.existsSync(userPngIcon)) {
  fs.copyFileSync(userPngIcon, path.join(RUNTIME_DIR, 'icon.png'));
}

const logoSrc = path.join(ROOT, 'public', 'assets', 'aistudio', 'logo_dfc8bc7e.png');
if (fs.existsSync(logoSrc)) {
  fs.copyFileSync(
    logoSrc,
    path.join(RUNTIME_DIR, 'public', 'assets', 'aistudio', 'logo_dfc8bc7e.png')
  );
}

const wasmSrc = path.join(ROOT, 'public', 'mediapipe-wasm');
const wasmNodeSrc = path.join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDst = path.join(RUNTIME_DIR, 'public', 'mediapipe-wasm');
if (fs.existsSync(wasmNodeSrc)) {
  fs.cpSync(wasmNodeSrc, wasmDst, { recursive: true });
} else if (fs.existsSync(wasmSrc)) {
  fs.cpSync(wasmSrc, wasmDst, { recursive: true });
}

const agentSrc = path.join(ROOT, 'scripts', 'portal-host-agent.mjs');
if (fs.existsSync(agentSrc)) {
  const runtimeScriptsDir = path.join(RUNTIME_DIR, 'scripts');
  fs.mkdirSync(runtimeScriptsDir, { recursive: true });
  fs.copyFileSync(agentSrc, path.join(runtimeScriptsDir, 'portal-host-agent.mjs'));
}

const doomAssetsSrc = path.join(ROOT, 'assets', 'doom');
if (fs.existsSync(doomAssetsSrc)) {
  const runtimeDoomDir = path.join(RUNTIME_DIR, 'assets', 'doom');
  fs.mkdirSync(path.dirname(runtimeDoomDir), { recursive: true });
  fs.cpSync(doomAssetsSrc, runtimeDoomDir, { recursive: true });
}

console.log(`[5/5] Verifying ${useBytecode ? 'server.cjs + server.jsc' : 'server.cjs'} under Electron V8 runtime...`);
await smokeTestBytenodeServer(electronBinary, RUNTIME_DIR, useBytecode);

console.log(`Prepared and verified Electron app-runtime at ${RUNTIME_DIR}`);
