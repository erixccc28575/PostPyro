const { app, BrowserWindow, ipcMain, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 840, minWidth: 380, minHeight: 600, backgroundColor: '#0b0b0d', autoHideMenuBar: true, title: 'PostPyro',
    icon: path.join(DIST, 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // Web links open in the normal browser; the app window never leaves the app.
  const external = url => { if (url.startsWith('https://')) void shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://postpyro/')) { e.preventDefault(); external(url); } });
  void win.loadURL('app://postpyro/index.html');
}

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(DIST + path.sep)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  if (app.isPackaged) {
    // Downloads from GitHub Releases and checks the SHA-512 from latest.yml before offering the update.
    const { autoUpdater } = require('electron-updater');
    let ready = null;
    const tell = () => { if (ready && win && !win.isDestroyed()) win.webContents.send('update-ready', ready); };
    autoUpdater.on('update-downloaded', i => { ready = i.version; tell(); });
    autoUpdater.on('error', e => console.error('update failed', e));
    win.webContents.on('did-finish-load', tell);
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    check(); setInterval(check, 6 * 3600e3);
    ipcMain.on('install-update', () => { if (ready) autoUpdater.quitAndInstall(); });
  }
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
