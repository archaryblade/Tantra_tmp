const { app, BrowserWindow, Menu, desktopCapturer, dialog, ipcMain, nativeImage, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_NAME = 'Tantra-Nous';
const PREFERRED_PORT_START = 47832;
const PREFERRED_PORT_END = 47852;
const MAX_READ_BYTES = 250 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|png|jpe?g|webp)$/i;
const ALLOWED_VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)$/i;

app.setName(APP_NAME);

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('disable-dev-shm-usage');
}
if (
  (process.platform === 'linux' || process.platform === 'win32') &&
  process.env.TANTRA_SANDBOX !== '1' &&
  !app.commandLine.hasSwitch('no-sandbox')
) {
  app.commandLine.appendSwitch('no-sandbox');
}

let mainWindow = null;
let serverProcess = null;
let serverExitInfo = null;
let serverStderrTail = '';
let appOrigin = '';
let isQuitting = false;
const authorizedRoots = new Set();

function getAuthorizedRootsFile() {
  return path.join(app.getPath('userData'), 'data', 'authorized-roots.json');
}

function loadPersistedAuthorizedRoots() {
  try {
    const filePath = getAuthorizedRootsFile();
    if (!fs.existsSync(filePath)) return;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(raw)) return;
    for (const candidate of raw) {
      if (typeof candidate !== 'string' || !candidate.trim()) continue;
      try {
        const real = fs.realpathSync(candidate);
        if (fs.statSync(real).isDirectory()) {
          authorizedRoots.add(real);
        }
      } catch {
        // Ignore missing/unmounted directory
      }
    }
  } catch {
    // Ignore read errors
  }
}

function persistAuthorizedRoots() {
  try {
    const filePath = getAuthorizedRootsFile();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(authorizedRoots), null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    // Ignore write failures
  }
}

function resolveAppRuntimeDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app-runtime');
  }
  return path.resolve(__dirname, '..', 'dist-electron', 'app-runtime');
}

function resolveWindowIcon() {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'app-runtime', 'icon.png'),
        path.join(process.resourcesPath, 'app-runtime', 'public', 'assets', 'aistudio', 'logo_dfc8bc7e.png'),
      ]
    : [
        path.resolve(__dirname, '..', 'build', 'icon.png'),
        path.resolve(__dirname, '..', 'public', 'assets', 'aistudio', 'logo_dfc8bc7e.png'),
      ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function canBindPort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => {
      const addr = srv.address();
      const boundPort = addr && typeof addr === 'object' ? addr.port : port;
      srv.close(() => resolve(boundPort));
    });
  });
}

async function pickAvailablePort() {
  for (let p = PREFERRED_PORT_START; p <= PREFERRED_PORT_END; p++) {
    const ok = await canBindPort(p);
    if (ok) return ok;
  }
  const fallback = await canBindPort(0);
  if (!fallback) {
    throw new Error('Could not bind a local loopback port for the Tantra-Nous backend.');
  }
  return fallback;
}

function waitForServerReady(baseUrl, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (isQuitting) {
        reject(new Error('Application is quitting'));
        return;
      }
      if (serverExitInfo) {
        const detail = serverStderrTail.trim() ? `\n${serverStderrTail.trim()}` : '';
        reject(
          new Error(
            `Embedded server exited before startup (code=${serverExitInfo.code}, signal=${serverExitInfo.signal}).${detail}`
          )
        );
        return;
      }
      const req = http.get(`${baseUrl}/api/bootstrap`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });
      req.on('error', retry);
      req.setTimeout(800, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (serverExitInfo) {
        const detail = serverStderrTail.trim() ? `\n${serverStderrTail.trim()}` : '';
        reject(
          new Error(
            `Embedded server exited before startup (code=${serverExitInfo.code}, signal=${serverExitInfo.signal}).${detail}`
          )
        );
        return;
      }
      if (Date.now() >= deadline) {
        reject(new Error(`Timed out waiting for local server at ${baseUrl}`));
        return;
      }
      setTimeout(attempt, 150);
    };
    attempt();
  });
}

function startEmbeddedServer(port) {
  const runtimeDir = resolveAppRuntimeDir();
  const serverEntry = path.join(runtimeDir, 'server.cjs');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(
      `Desktop runtime bundle missing at "${serverEntry}". Run "npm run desktop:prep" first.`
    );
  }

  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  serverExitInfo = null;
  serverStderrTail = '';

  const child = spawn(
    process.execPath,
    [serverEntry, '--port', String(port), '--host', '127.0.0.1'],
    {
      cwd: runtimeDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        TANTRA_APP_DIR: runtimeDir,
        TANTRA_DATA_DIR: dataDir,
        TANTRA_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  child.stdout?.on('data', (chunk) => {
    if (!app.isPackaged) {
      process.stdout.write(`[server] ${chunk}`);
    }
  });
  child.stderr?.on('data', (chunk) => {
    const text = String(chunk);
    serverStderrTail = (serverStderrTail + text).slice(-2000);
    process.stderr.write(`[server] ${text}`);
  });
  child.on('exit', (code, signal) => {
    serverProcess = null;
    if (!isQuitting) {
      serverExitInfo = { code, signal };
      if (code !== 0 && code !== null) {
        console.error(`[server] exited unexpectedly (code=${code}, signal=${signal})`);
      }
    }
  });

  serverProcess = child;
  return child;
}

function stopEmbeddedServer() {
  if (!serverProcess) return;
  const child = serverProcess;
  serverProcess = null;
  try {
    child.kill('SIGTERM');
    setTimeout(() => {
      try {
        if (!child.killed) child.kill('SIGKILL');
      } catch {
        // Ignore kill cleanup errors
      }
    }, 1500).unref();
  } catch {
    // Ignore kill cleanup errors
  }
}

function assertAuthorizedSender(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || '';
  if (!appOrigin || !senderUrl.startsWith(appOrigin)) {
    throw new Error('Blocked unauthorized IPC request origin');
  }
}

function resolveAuthorizedRoot(dirPath) {
  if (typeof dirPath !== 'string' || !dirPath.trim()) {
    throw new Error('Invalid directory path');
  }
  const realRoot = fs.realpathSync(dirPath);
  if (!authorizedRoots.has(realRoot)) {
    throw new Error('Directory access denied: folder has not been selected via native picker');
  }
  return realRoot;
}

function isAllowedPaperRelPath(relPath) {
  const base = path.posix.basename(relPath.replace(/\\/g, '/'));
  return base === 'papers.json' || ALLOWED_EXT_RE.test(base);
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit Tantra-Nous' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
  ];
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate(template) : null);
}

function registerIpcHandlers() {
  ipcMain.handle('tantra:pickDirectory', async (event) => {
    assertAuthorizedSender(event);
    const result = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Select Past Papers Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) return null;
    const realRoot = fs.realpathSync(result.filePaths[0]);
    authorizedRoots.add(realRoot);
    persistAuthorizedRoots();
    return realRoot;
  });

  ipcMain.handle('tantra:restoreAuthorizedDir', async (event, dirPath) => {
    assertAuthorizedSender(event);
    if (typeof dirPath !== 'string' || !dirPath.trim()) return null;
    try {
      const realRoot = fs.realpathSync(dirPath);
      if (authorizedRoots.has(realRoot) && fs.statSync(realRoot).isDirectory()) {
        return realRoot;
      }
    } catch {
      return null;
    }
    return null;
  });

  ipcMain.handle('tantra:listFilesRecursive', async (event, dirPath) => {
    assertAuthorizedSender(event);
    const realRoot = resolveAuthorizedRoot(dirPath);
    const items = [];
    const stack = [{ absDir: realRoot, relPrefix: '' }];

    while (stack.length > 0) {
      const current = stack.pop();
      const entries = await fs.promises.readdir(current.absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const absEntry = path.join(current.absDir, entry.name);
        let realEntry;
        try {
          realEntry = fs.realpathSync(absEntry);
        } catch {
          continue;
        }
        if (realEntry !== realRoot && !realEntry.startsWith(realRoot + path.sep)) {
          continue;
        }
        const relPath = current.relPrefix ? `${current.relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          stack.push({ absDir: realEntry, relPrefix: relPath });
        } else if (entry.isFile() && isAllowedPaperRelPath(relPath)) {
          const stat = await fs.promises.stat(realEntry);
          items.push({ relPath, sizeBytes: stat.size });
        }
      }
    }

    items.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return items;
  });

  ipcMain.handle('tantra:readFileBuffer', async (event, dirPath, relPath) => {
    assertAuthorizedSender(event);
    const realRoot = resolveAuthorizedRoot(dirPath);
    if (typeof relPath !== 'string' || !relPath.trim() || relPath.includes('\0')) {
      throw new Error('Invalid file path');
    }
    const normalizedRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!isAllowedPaperRelPath(normalizedRel)) {
      throw new Error('File type is not permitted for Paper Hub');
    }
    const resolvedTarget = path.resolve(realRoot, normalizedRel);
    if (!resolvedTarget.startsWith(realRoot + path.sep)) {
      throw new Error('Path traversal blocked');
    }
    const realTarget = fs.realpathSync(resolvedTarget);
    if (!realTarget.startsWith(realRoot + path.sep)) {
      throw new Error('Symlink escape blocked');
    }
    const stat = await fs.promises.stat(realTarget);
    if (!stat.isFile()) {
      throw new Error('Target is not a regular file');
    }
    if (stat.size > MAX_READ_BYTES) {
      throw new Error('File exceeds maximum allowed size (250 MB)');
    }
    const buf = await fs.promises.readFile(realTarget);
    return new Uint8Array(buf);
  });

  ipcMain.handle('tantra:writePaperFile', async (event, dirPath, relPath, textContent) => {
    assertAuthorizedSender(event);
    const realRoot = resolveAuthorizedRoot(dirPath);
    if (typeof relPath !== 'string' || relPath.replace(/\\/g, '/').replace(/^\/+/, '') !== 'papers.json') {
      throw new Error('Only papers.json may be written directly inside the Paper Hub folder');
    }
    if (typeof textContent !== 'string' || textContent.length > 20 * 1024 * 1024) {
      throw new Error('Invalid papers.json payload');
    }
    const resolvedTarget = path.resolve(realRoot, 'papers.json');
    if (!resolvedTarget.startsWith(realRoot + path.sep)) {
      throw new Error('Path traversal blocked');
    }
    if (fs.existsSync(resolvedTarget)) {
      const realExisting = fs.realpathSync(resolvedTarget);
      if (!realExisting.startsWith(realRoot + path.sep)) {
        throw new Error('Symlink escape blocked');
      }
    }
    const tmpFile = `${resolvedTarget}.tmp`;
    await fs.promises.writeFile(tmpFile, textContent, 'utf8');
    await fs.promises.rename(tmpFile, resolvedTarget);
    return true;
  });

  ipcMain.handle('tantra:saveExportFile', async (event, options) => {
    assertAuthorizedSender(event);
    const defaultName =
      options && typeof options.defaultName === 'string' && options.defaultName.trim()
        ? path.basename(options.defaultName.trim())
        : 'tantra-nous-export.json';
    const content = options && typeof options.content === 'string' ? options.content : '';
    const filters = Array.isArray(options?.filters) ? options.filters : undefined;
    const res = await dialog.showSaveDialog(mainWindow || undefined, {
      title: 'Save Export File',
      defaultPath: path.join(app.getPath('documents') || app.getPath('home'), defaultName),
      ...(filters ? { filters } : {}),
    });
    if (res.canceled || !res.filePath) {
      return { saved: false, canceled: true };
    }
    const tmp = `${res.filePath}.tmp`;
    await fs.promises.writeFile(tmp, content, 'utf8');
    await fs.promises.rename(tmp, res.filePath);
    return { saved: true, canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('tantra:pickVideoFiles', async (event) => {
    assertAuthorizedSender(event);
    const result = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Select Wallpaper Videos',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video Files', extensions: ['mp4', 'webm', 'mov', 'm4v', 'ogv'] }],
    });
    if (result.canceled || !Array.isArray(result.filePaths)) return [];
    const out = [];
    for (const rawPath of result.filePaths) {
      try {
        const real = fs.realpathSync(rawPath);
        if (ALLOWED_VIDEO_EXT_RE.test(real) && fs.statSync(real).isFile()) {
          out.push({
            path: real,
            name: path.basename(real, path.extname(real)),
          });
        }
      } catch {
        // Ignore unreadable file
      }
    }
    return out;
  });

  ipcMain.handle('tantra:pickVideoDirectory', async (event) => {
    assertAuthorizedSender(event);
    const result = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Select Video Wallpapers Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) return [];
    const realRoot = fs.realpathSync(result.filePaths[0]);
    const collected = [];
    const stack = [{ absDir: realRoot, relPrefix: '' }];

    while (stack.length > 0 && collected.length < 200) {
      const current = stack.pop();
      const entries = await fs.promises.readdir(current.absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const absEntry = path.join(current.absDir, entry.name);
        let realEntry;
        try {
          realEntry = fs.realpathSync(absEntry);
        } catch {
          continue;
        }
        if (realEntry !== realRoot && !realEntry.startsWith(realRoot + path.sep)) {
          continue;
        }
        const relPath = current.relPrefix ? `${current.relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          stack.push({ absDir: realEntry, relPrefix: relPath });
        } else if (entry.isFile() && ALLOWED_VIDEO_EXT_RE.test(entry.name)) {
          collected.push({
            path: realEntry,
            relPath,
            name: relPath.replace(/\.[^.]+$/, '').replace(/\//g, ' / '),
          });
          if (collected.length >= 200) break;
        }
      }
    }
    collected.sort((a, b) => a.relPath.localeCompare(b.relPath, undefined, { numeric: true, sensitivity: 'base' }));
    return collected.map(({ path: p, name }) => ({ path: p, name }));
  });
}

function createMainWindow(url) {
  const appIcon = resolveWindowIcon();
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: '#0b1120',
    icon: appIcon,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  if (appIcon && typeof win.setIcon === 'function') {
    win.setIcon(appIcon);
  }

  const showFallbackTimer = setTimeout(() => {
    if (!win.isDestroyed() && !win.isVisible()) {
      win.show();
    }
  }, 3000);

  win.once('ready-to-show', () => {
    clearTimeout(showFallbackTimer);
    if (!win.isDestroyed() && !win.isVisible()) {
      win.show();
    }
  });

  win.webContents.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(APP_NAME);
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin !== appOrigin) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url: rawUrl }) => {
    try {
      const parsed = new URL(rawUrl);
      const isSameOriginBlob =
        parsed.protocol === 'blob:' && appOrigin && rawUrl.startsWith(`blob:${appOrigin}/`);
      const isSameOriginHttp =
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.origin === appOrigin;
      if (isSameOriginBlob || isSameOriginHttp) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 1120,
            height: 820,
            autoHideMenuBar: true,
            backgroundColor: '#0b1120',
            icon: appIcon,
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false,
            },
          },
        };
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed popup URLs
    }
    return { action: 'deny' };
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  void win.loadURL(url);
  mainWindow = win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      if (process.argv.includes('--reset-data')) {
        const dataDir = path.join(app.getPath('userData'), 'data');
        fs.rmSync(dataDir, { recursive: true, force: true });
        await session.defaultSession.clearStorageData();
      }
      loadPersistedAuthorizedRoots();
      buildAppMenu();
      registerIpcHandlers();

      const externalDevUrl = process.env.TANTRA_DEV_URL?.trim();
      let targetUrl = '';
      if (externalDevUrl) {
        const parsed = new URL(externalDevUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('Invalid TANTRA_DEV_URL protocol');
        }
        appOrigin = parsed.origin;
        targetUrl = parsed.origin;
      } else {
        const port = await pickAvailablePort();
        appOrigin = `http://127.0.0.1:${port}`;
        targetUrl = appOrigin;
        startEmbeddedServer(port);
      }

      session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
        const reqOrigin = (() => {
          try {
            return new URL(details?.requestingUrl || '').origin;
          } catch {
            return '';
          }
        })();
        if (
          reqOrigin === appOrigin &&
          (permission === 'media' || permission === 'fullscreen' || permission === 'pointerLock')
        ) {
          callback(true);
          return;
        }
        callback(false);
      });

      session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
        try {
          const frameUrl = request?.frame?.url || '';
          const reqOrigin = frameUrl ? new URL(frameUrl).origin : '';
          if (!appOrigin || reqOrigin !== appOrigin) {
            callback({});
            return;
          }
          const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
          if (!sources || sources.length === 0) {
            callback({});
            return;
          }
          callback({ video: sources[0] });
        } catch {
          callback({});
        }
      });

      await waitForServerReady(appOrigin);
      createMainWindow(targetUrl);

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0 && targetUrl) {
          createMainWindow(targetUrl);
        }
      });
    } catch (err) {
      dialog.showErrorBox(`${APP_NAME} Startup Error`, String(err?.message || err));
      isQuitting = true;
      stopEmbeddedServer();
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopEmbeddedServer();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      isQuitting = true;
      stopEmbeddedServer();
      app.quit();
    }
  });
}
