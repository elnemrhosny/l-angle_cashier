import { app, BrowserWindow, ipcMain, utilityProcess, dialog } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { autoUpdater } from 'electron-updater';
app.commandLine.appendSwitch('lang', 'fr-FR');
let win: BrowserWindow | null = null;
let worker: ReturnType<typeof utilityProcess.fork>;
let serial = 0;
let lastActivity = Date.now();
let hasDraft = true;
let readyUpdate = false;
const pending = new Map<
  number,
  { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }
>();
const target =
  process.env.VITE_DEV_SERVER_URL || pathToFileURL(join(__dirname, '../dist/index.html')).href;
function trusted(event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent) {
  return (
    event.sender === win?.webContents &&
    event.senderFrame === win?.webContents.mainFrame &&
    event.senderFrame.url.split('#')[0] === target
  );
}
function call(method: string, payload: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Le service local ne répond pas.'));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    worker.postMessage({ id, method, payload });
  });
}
if (!app.isPackaged && process.env.CAISSE_USER_DATA)
  app.setPath('userData', process.env.CAISSE_USER_DATA);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  win?.show();
  win?.focus();
});
app.whenReady().then(() => {
  worker = utilityProcess.fork(
    join(__dirname, 'worker.cjs'),
    [join(app.getPath('userData'), 'caisse.sqlite')],
    { serviceName: 'L’Angle 49 — Données' },
  );
  worker.on('message', (message: { id: number; error?: string; result: unknown }) => {
    const p = pending.get(message.id);
    if (p) {
      clearTimeout(p.timer);
      pending.delete(message.id);
      message.error ? p.reject(new Error(message.error)) : p.resolve(message.result);
    }
  });
  worker.on('exit', () => {
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error('Le service de données est arrêté. Relancez la caisse.'));
    }
    pending.clear();
  });
  win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#f6f4ee',
    title: 'L’Angle 49 — Caisse',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== target) e.preventDefault();
  });
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  ipcMain.handle('caisse:call', async (e, method, payload) => {
    if (!trusted(e)) throw new Error('Requête refusée.');
    if (typeof method !== 'string') throw new Error('Action invalide.');
    return call(method, payload);
  });
  ipcMain.on('caisse:activity', (e, draft) => {
    if (trusted(e)) {
      lastActivity = Date.now();
      hasDraft = Boolean(draft);
    }
  });
  win.loadURL(target).catch((error) => dialog.showErrorBox('Démarrage impossible', String(error)));
  const feed = process.env.CAISSE_UPDATE_URL;
  if (app.isPackaged && feed?.startsWith('https://')) {
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.setFeedURL({ provider: 'generic', url: feed });
    autoUpdater.on('error', (e) => console.error('Update:', e.message));
    autoUpdater.on('update-downloaded', () => {
      readyUpdate = true;
    });
    const check = () => void autoUpdater.checkForUpdates().catch(() => {});
    check();
    setInterval(check, 4 * 3600000).unref();
    setInterval(() => {
      if (readyUpdate && !hasDraft && !pending.size && Date.now() - lastActivity > 10 * 60000)
        autoUpdater.quitAndInstall(false, true);
    }, 60000).unref();
  }
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => worker?.kill());
