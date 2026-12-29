const { app, BrowserWindow, ipcMain, session, clipboard, shell, net, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Store } = require('./store');
const { MODEL, BIG_MODEL, isReady, download } = require('./model');
const { Whisper } = require('./whisper');
const { createSpeller } = require('./speller');
const { setupUpdates, installUpdate } = require('./updater');

// Csak fejlesztéskor és teszteléskor: külön adatmappa.
if (!app.isPackaged && process.env.HAZI_DATA) app.setPath('userData', process.env.HAZI_DATA);

const PAGE = path.join(__dirname, '../renderer/index.html');
let win;
let whisper;
const downloads = new Map();

const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 780, minWidth: 760, minHeight: 520, show: false,
    title: 'Házi Diktáló', backgroundColor: '#f6f4ee', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false,
    },
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(PAGE);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(start).catch((e) => { dialog.showErrorBox('Házi Diktáló', e.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
  app.on('quit', () => whisper?.stop());
}

function start() {
  const data = app.getPath('userData');
  const modelDir = path.join(data, 'modell');
  const store = new Store(path.join(data, 'hazik'));
  const vendor = app.isPackaged ? process.resourcesPath : path.join(__dirname, '../../vendor');
  whisper = new Whisper(path.join(vendor, 'whisper', 'whisper-server.exe'), path.join(modelDir, MODEL.file),
    path.join(vendor, 'whisper-gpu', 'whisper-server.exe'), (engine) => send('engine', engine),
    () => path.join(modelDir, isReady(modelDir, BIG_MODEL) ? BIG_MODEL.file : MODEL.file));
  const fetchModel = (model, channel) => {
    if (!downloads.has(model)) {
      downloads.set(model, download(modelDir, (p) => send(channel, p), (u, o) => net.fetch(u, o), model).finally(() => downloads.delete(model)));
    }
    return downloads.get(model);
  };

  const correct = createSpeller(path.join(vendor, 'szotar'));

  const own = pathToFileURL(PAGE).href;
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) =>
    done(permission === 'media' && wc.getURL() === own && (details.mediaTypes || []).every((t) => t === 'audio')));

  ipcMain.handle('list', () => store.list());
  // Szinkron, hogy bezáráskor se vesszen el az utolsó módosítás.
  ipcMain.on('save', (e, hw) => {
    try { store.save(hw); e.returnValue = null; } catch (err) { e.returnValue = err.message; }
  });
  ipcMain.handle('trash', (_e, id) => shell.trashItem(store.file(id)));
  ipcMain.handle('copy', (_e, text) => clipboard.writeText(String(text)));
  ipcMain.handle('version', () => app.getVersion());
  ipcMain.handle('model-ready', () => isReady(modelDir));
  ipcMain.handle('model-download', async () => {
    await fetchModel(MODEL, 'model-progress');
    whisper.start().catch(() => {});
  });
  ipcMain.handle('big-ready', () => isReady(modelDir, BIG_MODEL));
  ipcMain.handle('big-download', async () => {
    await fetchModel(BIG_MODEL, 'big-progress');
    await whisper.restart();
  });
  ipcMain.handle('transcribe', async (_e, wav, language) => {
    const text = await whisper.transcribe(wav, language);
    // Az angolhoz nem nyúlunk: ott a saját hibáidnak látszaniuk kell.
    return { raw: text, ...(language === 'hu' ? await correct(text) : { text, fixes: [] }) };
  });
  ipcMain.handle('engine', () => whisper.engine);
  ipcMain.handle('update-install', () => installUpdate());
  ipcMain.once('ui-ready', () => { if (app.isPackaged) setupUpdates((s) => send('update', s)); });

  if (isReady(modelDir)) whisper.start().catch(() => {});
  createWindow();
}
