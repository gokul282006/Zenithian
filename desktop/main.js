const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');

const APP_URL = 'https://terraciviq.vercel.app';
const INTERNAL_HOSTS = new Set([
  'terraciviq.vercel.app',
  'ai-location-intelligence-public-content-platform.vercel.app',
  'zenithian.vercel.app',
]);

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 390,
    minHeight: 640,
    title: 'TerraCiviq AI — Location Intelligence & Public Content Platform',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Allow geolocation inside the trusted TerraCiviq AI app
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    try {
      const originHost = new URL(webContents.getURL()).hostname;
      if (INTERNAL_HOSTS.has(originHost) && (permission === 'geolocation' || permission === 'notifications')) {
        callback(true);
        return;
      }
    } catch {
      // ignore
    }
    callback(false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (INTERNAL_HOSTS.has(parsed.hostname)) {
        return { action: 'allow' };
      }
    } catch {
      // ignore
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'mailto:' || !INTERNAL_HOSTS.has(parsed.hostname)) {
        event.preventDefault();
        shell.openExternal(targetUrl);
      }
    } catch {
      // ignore
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode) => {
    if (errorCode === -3) return; // Aborted navigation
    mainWindow.loadFile(path.join(__dirname, 'offline.html'));
  });

  mainWindow.loadURL(APP_URL);
}

const template = [
  {
    label: 'TerraCiviq AI',
    submenu: [
      { label: 'Home', click: () => mainWindow?.loadURL(APP_URL) },
      { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow?.reload() },
      { type: 'separator' },
      { role: 'quit' },
    ],
  },
  { role: 'editMenu' },
  { role: 'viewMenu' },
  { role: 'windowMenu' },
];

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
