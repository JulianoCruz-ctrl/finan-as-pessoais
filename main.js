// Finanças Pessoais — processo principal (Electron)
// Todos os dados ficam no computador do usuário, em formato JSON.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_NAME = 'Finanças Pessoais';
app.setName('financas-pessoais');
// Interface em português (datas dd/mm/aaaa nos campos de data)
app.commandLine.appendSwitch('lang', 'pt-BR');

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'financas-dados.json');
const backupDir = () => path.join(dataDir(), 'backups');
const MAX_BACKUPS = 30;

let mainWindow = null;

function ensureDirs() {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.mkdirSync(backupDir(), { recursive: true });
}

function atomicWrite(file, content) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, file);
}

function todayStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Um backup automático por dia (mantém os últimos MAX_BACKUPS)
function dailyBackup(content, force = false) {
  try {
    ensureDirs();
    const name = force
      ? `financas-${todayStamp()}-${Date.now()}.json`
      : `financas-${todayStamp()}.json`;
    const target = path.join(backupDir(), name);
    if (!force && fs.existsSync(target)) return null;
    fs.writeFileSync(target, content, 'utf-8');
    const files = fs.readdirSync(backupDir()).filter((f) => f.endsWith('.json')).sort();
    while (files.length > MAX_BACKUPS) {
      fs.unlinkSync(path.join(backupDir(), files.shift()));
    }
    return target;
  } catch (e) {
    console.error('Falha no backup', e);
    return null;
  }
}

function loadData() {
  ensureDirs();
  if (!fs.existsSync(dataFile())) return null;
  try {
    const raw = fs.readFileSync(dataFile(), 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    // Arquivo corrompido: preserva uma cópia e tenta o backup mais recente
    const broken = dataFile() + '.corrompido-' + Date.now();
    try { fs.copyFileSync(dataFile(), broken); } catch (_) {}
    const files = fs.existsSync(backupDir())
      ? fs.readdirSync(backupDir()).filter((f) => f.endsWith('.json')).sort().reverse()
      : [];
    for (const f of files) {
      try { return JSON.parse(fs.readFileSync(path.join(backupDir(), f), 'utf-8')); } catch (_) {}
    }
    return null;
  }
}

function saveData(json) {
  ensureDirs();
  atomicWrite(dataFile(), json);
  dailyBackup(json);
  return true;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: APP_NAME,
    backgroundColor: '#0d0d0d',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Atalhos úteis (sem menu visível)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.control && input.shift && input.key.toLowerCase() === 'i') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
    if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
    if (input.control && (input.key === '=' || input.key === '+')) {
      mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() + 0.5);
      event.preventDefault();
    }
    if (input.control && input.key === '-') {
      mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() - 0.5);
      event.preventDefault();
    }
    if (input.control && input.key === '0') {
      mainWindow.webContents.setZoomLevel(0);
      event.preventDefault();
    }
  });

  // Links externos nunca abrem dentro do app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) e.preventDefault();
  });
}

// ---------- IPC ----------
ipcMain.handle('data:load', () => loadData());
ipcMain.handle('data:save', (_e, json) => saveData(json));
ipcMain.on('data:saveSync', (e, json) => {
  try { saveData(json); e.returnValue = true; } catch (err) { e.returnValue = false; }
});

ipcMain.handle('data:backupNow', (_e, json) => dailyBackup(json, true));

ipcMain.handle('data:listBackups', () => {
  ensureDirs();
  return fs.readdirSync(backupDir())
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((f) => {
      const st = fs.statSync(path.join(backupDir(), f));
      return { name: f, size: st.size, mtime: st.mtimeMs };
    });
});

ipcMain.handle('data:readBackup', (_e, name) => {
  const safe = path.basename(name);
  const p = path.join(backupDir(), safe);
  return JSON.parse(fs.readFileSync(p, 'utf-8'));
});

ipcMain.handle('file:exportText', async (_e, { content, defaultName, filters }) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Salvar arquivo',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: filters || [{ name: 'Todos', extensions: ['*'] }],
  });
  if (res.canceled || !res.filePath) return null;
  // BOM para o Excel/LibreOffice reconhecerem acentos em CSV
  const out = res.filePath.toLowerCase().endsWith('.csv') ? '﻿' + content : content;
  fs.writeFileSync(res.filePath, out, 'utf-8');
  return res.filePath;
});

ipcMain.handle('file:importText', async (_e, { filters }) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Abrir arquivo',
    properties: ['openFile'],
    filters: filters || [{ name: 'Todos', extensions: ['*'] }],
  });
  if (res.canceled || !res.filePaths.length) return null;
  return { path: res.filePaths[0], content: fs.readFileSync(res.filePaths[0], 'utf-8') };
});

ipcMain.handle('file:printPDF', async (_e, { defaultName }) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Salvar relatório em PDF',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (res.canceled || !res.filePath) return null;
  const pdf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    landscape: false,
    margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
  });
  fs.writeFileSync(res.filePath, pdf);
  return res.filePath;
});

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  dataFile: dataFile(),
  backupDir: backupDir(),
  electron: process.versions.electron,
}));

ipcMain.handle('app:openDataFolder', () => shell.openPath(dataDir()));
ipcMain.handle('app:showItem', (_e, p) => shell.showItemInFolder(p));

// ---------- ciclo de vida ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
