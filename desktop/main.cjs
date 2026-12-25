// Desktop shell: shows the built web app (dist/) in its own window, without a server or a browser.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');
const HOME = 'app://chess/index.html';

// A fixed "app://" address behaves like a normal secure site: saved progress, the engine worker and WASM all work.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

function serve(request) {
  const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)));
  if (!file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(file).toString());
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    backgroundColor: '#312e2b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // keep analysing games while minimised
    },
  });
  win.once('ready-to-show', () => win.show());
  // Links open in the user's browser; the window itself never leaves the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://chess/')) e.preventDefault();
  });
  void win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // two windows would mean two copies of the saved progress
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    Menu.setApplicationMenu(null);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
