const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
const MAX_STORE_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

function getStorePath() {
  const userDataDir = app.getPath('userData');
  return path.join(userDataDir, 'amt-reviewer-data.json');
}

function readLocalStore() {
  try {
    const filePath = getStorePath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to read local store:', err);
    return null;
  }
}

function writeLocalStore(data) {
  try {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Invalid store payload.' };
    }
    const serialized = JSON.stringify(data, null, 2);
    if (Buffer.byteLength(serialized, 'utf-8') > MAX_STORE_BYTES) {
      return { ok: false, error: 'Store payload exceeds maximum allowed size.' };
    }
    const filePath = getStorePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    // Atomic write via temp file + rename to prevent corruption on unexpected power loss
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return { ok: true, path: filePath };
  } catch (err) {
    console.error('Failed to write local store:', err);
    return { ok: false, error: err.message };
  }
}

let mainWindow = null;

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'AMT Reviewer',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0B1F44',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Security: deny unexpected popups and block navigation to external URLs
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedOrigin = isDev ? process.env.VITE_DEV_SERVER_URL : 'file://';
    if (!targetUrl.startsWith(allowedOrigin)) {
      event.preventDefault();
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized', false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Window Controls IPC
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:toggleMaximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('window:isMaximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

// Persistent Local File Storage IPC (%APPDATA%/AMT-Reviewer/amt-reviewer-data.json)
ipcMain.handle('store:load', () => readLocalStore());
ipcMain.handle('store:save', (_event, payload) => writeLocalStore(payload));
ipcMain.handle('store:getPath', () => getStorePath());

// Print Score Report
ipcMain.handle('app:print', () => {
  if (!mainWindow) return { ok: false };
  mainWindow.webContents.print({ silent: false, printBackground: true });
  return { ok: true };
});

// Native File Dialogs for Excel (.xlsx/.xls), CSV, and JSON Import/Export
ipcMain.handle('dialog:exportFile', async (_event, opts = {}) => {
  if (!mainWindow) return { canceled: true };
  const encoding = opts.encoding === 'base64' ? 'base64' : 'utf8';
  const defaultName = typeof opts.defaultName === 'string'
    ? path.basename(opts.defaultName)
    : 'amt-export.xlsx';

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export File',
    defaultPath: defaultName,
    filters: Array.isArray(opts.filters) ? opts.filters : [
      { name: 'Excel Workbook (*.xlsx)', extensions: ['xlsx'] },
      { name: 'JSON Files (*.json)', extensions: ['json'] },
      { name: 'CSV Files (*.csv)', extensions: ['csv'] },
    ],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  if (typeof opts.content !== 'string') return { canceled: true };

  if (encoding === 'base64') {
    fs.writeFileSync(result.filePath, Buffer.from(opts.content, 'base64'));
  } else {
    fs.writeFileSync(result.filePath, opts.content, 'utf-8');
  }
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('dialog:importDataset', async () => {
  if (!mainWindow) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Dataset or Backup (Excel, CSV, or JSON)',
    properties: ['openFile'],
    filters: [
      { name: 'Supported Files (*.xlsx, *.xls, *.csv, *.json)', extensions: ['xlsx', 'xls', 'csv', 'json'] },
      { name: 'Excel Spreadsheets (*.xlsx, *.xls)', extensions: ['xlsx', 'xls'] },
      { name: 'CSV Files (*.csv)', extensions: ['csv'] },
      { name: 'JSON Files (*.json)', extensions: ['json'] },
    ],
  });
  if (result.canceled || !result.filePaths?.length) return { canceled: true };
  const filePath = result.filePaths[0];
  const stat = fs.statSync(filePath);
  if (stat.size > MAX_IMPORT_BYTES) {
    return { canceled: true, error: 'Selected file exceeds the 25 MB limit.' };
  }
  const buf = fs.readFileSync(filePath);
  return {
    canceled: false,
    filePath,
    fileName: path.basename(filePath),
    base64: buf.toString('base64'),
  };
});

ipcMain.handle('dialog:exportJson', async (_event, opts = {}) => {
  if (!mainWindow || typeof opts.content !== 'string') return { canceled: true };
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export JSON',
    defaultPath: typeof opts.defaultName === 'string' ? path.basename(opts.defaultName) : 'amt-export.json',
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  fs.writeFileSync(result.filePath, opts.content, 'utf-8');
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('dialog:importJson', async () => {
  if (!mainWindow) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import JSON',
    properties: ['openFile'],
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePaths?.length) return { canceled: true };
  const filePath = result.filePaths[0];
  const stat = fs.statSync(filePath);
  if (stat.size > MAX_IMPORT_BYTES) {
    return { canceled: true, error: 'Selected file exceeds the 25 MB limit.' };
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return { canceled: false, filePath, content };
});

function validateSafeHubUrl(rawUrl) {
  const parsed = new URL(String(rawUrl || '').trim());
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (!isHttps && !isLocalHttp) {
    throw new Error('Only HTTPS (or localhost) URLs are allowed.');
  }
  return parsed.toString();
}

// Secure HTTPS / Localhost Sync Fetch for Master Database Hub (keeps renderer CSP locked down)
ipcMain.handle('sync:fetchBank', async (_event, rawUrl) => {
  try {
    const safeUrl = validateSafeHubUrl(rawUrl);
    const resp = await fetch(safeUrl, {
      method: 'GET',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(15000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Sync server returned HTTP ${resp.status}.` };
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > MAX_IMPORT_BYTES) {
      return { ok: false, error: 'Sync payload exceeds 25 MB limit.' };
    }

    const payload = JSON.parse(buf.toString('utf-8'));
    if (!payload || !Array.isArray(payload.questions) || payload.questions.length === 0) {
      return { ok: false, error: 'Invalid sync payload: missing questions list.' };
    }

    return { ok: true, payload };
  } catch (err) {
    return { ok: false, error: err?.message || 'Could not reach Master Database Sync Hub.' };
  }
});

// Safe external browser launch for Streamlit Master Database Hub (HTTPS or localhost only)
ipcMain.handle('shell:openExternal', async (_event, rawUrl) => {
  try {
    const safeUrl = validateSafeHubUrl(rawUrl);
    await shell.openExternal(safeUrl);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Invalid URL.' };
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.denberg28.amtreviewer');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
