#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'tantra');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const CACHE_DIR = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'tantra');
const PID_FILE = path.join(CACHE_DIR, 'tantra.pid');
const LOG_FILE = path.join(CACHE_DIR, 'tantra.log');

function isTantraProject(dir) {
  if (!dir) return false;
  return (
    fs.existsSync(path.join(dir, 'package.json')) &&
    fs.existsSync(path.join(dir, 'server.ts'))
  );
}

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    }
  } catch {
    // Ignore malformed config
  }
  return {};
}

function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(next, null, 2)}\n`, 'utf-8');
  return next;
}

function resolveProjectDir(explicitDir) {
  if (explicitDir) {
    const resolved = path.resolve(explicitDir);
    if (isTantraProject(resolved)) return resolved;
    console.error(`Error: "${resolved}" does not look like a Tantra Nous project (missing package.json or server.ts).`);
    process.exit(1);
  }

  const envDir = process.env.TANTRA_DIR;
  if (envDir && isTantraProject(path.resolve(envDir))) {
    return path.resolve(envDir);
  }

  // Symlink-resolved repo root (works automatically with `npm link` or `~/.local/bin/tantra` symlink)
  const selfReal = fs.realpathSync(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(path.dirname(selfReal), '..');
  if (isTantraProject(repoRoot)) {
    return repoRoot;
  }

  const cfg = readConfig();
  if (cfg.projectDir && isTantraProject(cfg.projectDir)) {
    return cfg.projectDir;
  }

  if (isTantraProject(process.cwd())) {
    return process.cwd();
  }

  console.error(
    'Error: Could not locate your Tantra Nous project folder.\n' +
      'Run: tantra set-dir /path/to/your/tantra-nous-folder',
  );
  process.exit(1);
}

function checkHealth(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/bootstrap`, (res) => {
      res.resume();
      resolve(Boolean(res.statusCode && res.statusCode < 500));
    });
    req.on('error', () => resolve(false));
    req.setTimeout(500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkHealth(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function openBrowser(url) {
  const platform = process.platform;
  if (platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  const candidates = ['google-chrome', 'chromium', 'chromium-browser', 'xdg-open'];
  for (const bin of candidates) {
    const which = spawnSync('which', [bin], { encoding: 'utf-8' });
    if (which.status === 0) {
      const args = bin === 'xdg-open' ? [url] : [`--app=${url}`];
      spawn(bin, args, { detached: true, stdio: 'ignore' }).unref();
      return;
    }
  }
}

function printHelp() {
  console.log(`Tantra Nous Global CLI

Usage:
  tantra start [options]    Run "npm run dev" inside the Tantra Nous project folder
  tantra dev [options]      Alias for "tantra start"
  tantra stop               Stop a background Tantra Nous process started with --bg
  tantra status [--port N]  Show resolved project path and server status
  tantra path               Print the resolved Tantra Nous project directory
  tantra set-dir [PATH]     Save default Tantra Nous project path (defaults to current folder)
  tantra logs               Show recent logs from background mode

Options for start/dev:
  --port, -p <number>       Port to run on (default: 3000)
  --lan                     Bind 0.0.0.0 for LAN access (unauthenticated; default is 127.0.0.1)
  --bg, -d                  Run detached in the background and return immediately
  --open, -o                Open Tantra Nous in browser once ready
  --prod                    Run "npm run start" instead of "npm run dev"
  --dir <path>              Override Tantra Nous project directory for this run
`);
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      flags.port = Number(argv[++i]);
    } else if (arg === '--dir') {
      flags.dir = argv[++i];
    } else if (arg === '--bg' || arg === '-d') {
      flags.bg = true;
    } else if (arg === '--open' || arg === '-o') {
      flags.open = true;
    } else if (arg === '--prod') {
      flags.prod = true;
    } else if (arg === '--lan') {
      flags.lan = true;
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else {
      positional.push(arg);
    }
  }
  return { cmd: positional[0] || 'help', rest: positional.slice(1), flags };
}

async function handleStart(flags) {
  const projectDir = resolveProjectDir(flags.dir);
  const port = Number(flags.port || process.env.PORT || 3000);
  const scriptName = flags.prod ? 'start' : 'dev';

  if (await checkHealth(port)) {
    const url = `http://localhost:${port}`;
    console.log(`Tantra Nous is already running at ${url} (project: ${projectDir})`);
    if (flags.open) openBrowser(url);
    return;
  }

  const env = {
    ...process.env,
    PORT: String(port),
    ...(flags.prod ? { NODE_ENV: 'production' } : {}),
    ...(flags.lan ? { TANTRA_ALLOW_LAN: '1' } : {}),
  };
  const npmArgs = ['run', scriptName, ...(flags.lan ? ['--', '--lan'] : [])];
  const spawnCmd = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npm';
  const spawnArgs = process.platform === 'win32' ? ['/d', '/c', 'npm.cmd', ...npmArgs] : npmArgs;

  if (flags.bg) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const outFd = fs.openSync(LOG_FILE, 'w');
    let child;
    try {
      child = spawn(spawnCmd, spawnArgs, {
        cwd: projectDir,
        env,
        detached: true,
        stdio: ['ignore', outFd, outFd],
      });
    } finally {
      fs.closeSync(outFd);
    }
    fs.writeFileSync(PID_FILE, `${child.pid}\n`, 'utf-8');
    child.unref();

    const ready = await waitForServer(port, 25000);
    const url = `http://localhost:${port}`;
    if (ready) {
      console.log(`Tantra Nous started in background (PID ${child.pid})`);
      console.log(`Project: ${projectDir}`);
      console.log(`URL:     ${url}`);
      console.log(`Logs:    ${LOG_FILE}`);
      if (flags.open) openBrowser(url);
      return;
    }
    console.error(`Started PID ${child.pid}, but server did not respond on port ${port}. Check logs: ${LOG_FILE}`);
    process.exit(1);
  }

  console.log(`Starting Tantra Nous in ${projectDir} -> npm run ${scriptName} (port ${port})`);
  const child = spawn(spawnCmd, spawnArgs, {
    cwd: projectDir,
    env,
    stdio: 'inherit',
  });

  if (flags.open) {
    waitForServer(port, 25000).then((ok) => {
      if (ok) openBrowser(`http://localhost:${port}`);
    });
  }

  const forwardSignal = (sig) => {
    if (!child.killed) child.kill(sig);
  };
  process.on('SIGINT', () => forwardSignal('SIGINT'));
  process.on('SIGTERM', () => forwardSignal('SIGTERM'));

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

function handleStop() {
  if (!fs.existsSync(PID_FILE)) {
    console.log('No background Tantra Nous PID file found.');
    return;
  }
  const pid = Number(fs.readFileSync(PID_FILE, 'utf-8').trim());
  if (!Number.isFinite(pid) || pid <= 0) {
    fs.rmSync(PID_FILE, { force: true });
    console.log('Cleared invalid PID file.');
    return;
  }
  try {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      process.kill(pid, 'SIGTERM');
    }
    fs.rmSync(PID_FILE, { force: true });
    console.log(`Stopped Tantra Nous background process (PID ${pid}).`);
  } catch (err) {
    fs.rmSync(PID_FILE, { force: true });
    console.log(`Process ${pid} was not running (${String(err)}). Cleaned PID file.`);
  }
}

async function handleStatus(flags) {
  const projectDir = resolveProjectDir(flags.dir);
  const port = Number(flags.port || process.env.PORT || 3000);
  const up = await checkHealth(port);
  console.log(`Project path: ${projectDir}`);
  console.log(`Port ${port}:   ${up ? `running (http://localhost:${port})` : 'not running'}`);
  if (fs.existsSync(PID_FILE)) {
    console.log(`BG PID file:  ${PID_FILE} (${fs.readFileSync(PID_FILE, 'utf-8').trim()})`);
  }
}

async function main() {
  const { cmd, rest, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || cmd === 'help') {
    printHelp();
    return;
  }

  if (cmd === 'start' || cmd === 'dev') {
    await handleStart(flags);
    return;
  }
  if (cmd === 'stop') {
    handleStop();
    return;
  }
  if (cmd === 'status') {
    await handleStatus(flags);
    return;
  }
  if (cmd === 'path') {
    console.log(resolveProjectDir(flags.dir));
    return;
  }
  if (cmd === 'set-dir') {
    const target = path.resolve(rest[0] || process.cwd());
    if (!isTantraProject(target)) {
      console.error(`Error: "${target}" does not contain package.json and server.ts.`);
      process.exit(1);
    }
    writeConfig({ projectDir: target });
    console.log(`Saved Tantra Nous project path: ${target}`);
    return;
  }
  if (cmd === 'logs') {
    if (!fs.existsSync(LOG_FILE)) {
      console.log(`No log file yet at ${LOG_FILE}`);
      return;
    }
    const lines = fs.readFileSync(LOG_FILE, 'utf-8').split('\n');
    console.log(lines.slice(-60).join('\n'));
    return;
  }

  console.error(`Unknown command: "${cmd}"`);
  printHelp();
  process.exit(1);
}

main();
