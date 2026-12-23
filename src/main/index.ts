import path from 'node:path';
import { app, BrowserWindow, session } from 'electron';
import type { DiagnosticLogEntry } from '../shared/types';
import { LocalDatabase } from './db/database';
import { registerIpcHandlers } from './ipc';
import { MpvController } from './native/mpv-controller';
import { initThumbnailCache } from './native/thumbnail';
import { extractMediaPathsFromArgv } from './windows-integration';

const isDev = !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL);

let mainWin: BrowserWindow | null = null;
let db: LocalDatabase | null = null;
let mpv: MpvController | null = null;
let pendingOpenFiles: string[] = [];
const diagnostics: DiagnosticLogEntry[] = [];

function addDiagnostic(level: 'info' | 'warn' | 'error', source: string, message: string): void {
  const entry: DiagnosticLogEntry = { timestamp: Date.now(), level, source, message };
  diagnostics.push(entry);
  if (diagnostics.length > 250) diagnostics.shift();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('diagnostic:entry', entry);
  }
}

// Single-instance lock so Explorer "Open With" routes multiple files into the active window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_evt, argv) => {
    const files = extractMediaPathsFromArgv(argv);
    if (mainWin) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.focus();
      if (files.length > 0) {
        mainWin.webContents.send('files:openExternal', files);
      }
    }
  });
}

async function createMainWindow(): Promise<void> {
  const userData = app.getPath('userData');
  initThumbnailCache(userData);

  db = new LocalDatabase();
  await db.init(userData);
  const settings = db.getSettings();

  mainWin = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#000000',
    show: false,
    title: 'Kistora',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  // Strict security: block unexpected navigation & popup windows
  mainWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWin.webContents.on('will-navigate', (evt, url) => {
    const allowedDev = isDev && process.env.VITE_DEV_SERVER_URL && url.startsWith(process.env.VITE_DEV_SERVER_URL);
    if (!allowedDev && !url.startsWith('file://')) {
      evt.preventDefault();
    }
  });

  // Strict CSP response headers for packaged app
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' http://localhost:5173 ws://localhost:5173;",
        ],
      },
    });
  });

  mpv = new MpvController(mainWin, settings, {
    onState: (state) => {
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('player:state', state);
      }
      // Periodically persist playback position in SQLite (skipped in Private/Incognito mode)
      if (
        db &&
        !db.getSettings().incognitoMode &&
        state.filePath &&
        state.active &&
        !state.paused &&
        state.position > 2 &&
        Math.floor(state.position) % 5 === 0
      ) {
        db.updatePlaybackPosition(state.filePath, state.position, state.duration);
      }
    },
    onSurfaceEvent: (evt) => {
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('player:surfaceEvent', evt);
      }
    },
    onLog: (level, message) => addDiagnostic(level, 'mpv', message),
    onEnded: (info) => {
      if (db && info.filePath) {
        db.updatePlaybackPosition(info.filePath, 0);
      }
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('player:ended', info);
      }
    },
  });

  registerIpcHandlers({
    mainWin,
    db,
    mpv,
    diagnostics,
    addDiagnostic,
  });

  mainWin.on('enter-full-screen', () => {
    mpv?.setFullscreenState(true);
    mainWin?.webContents.send('window:fullscreenChanged', true);
  });
  mainWin.on('leave-full-screen', () => {
    mpv?.setFullscreenState(false);
    mainWin?.webContents.send('window:fullscreenChanged', false);
  });
  mainWin.on('maximize', () => {
    mainWin?.webContents.send('window:stateChanged', { maximized: true });
  });
  mainWin.on('unmaximize', () => {
    mainWin?.webContents.send('window:stateChanged', { maximized: false });
  });

  mainWin.once('ready-to-show', () => {
    mainWin?.show();
    if (pendingOpenFiles.length > 0) {
      const files = [...pendingOpenFiles];
      pendingOpenFiles = [];
      setTimeout(() => {
        mainWin?.webContents.send('files:openExternal', files);
      }, 250);
    }
  });

  mainWin.on('closed', () => {
    if (mpv) {
      const st = mpv.getState();
      if (db && st.filePath && st.position > 0) {
        db.updatePlaybackPosition(st.filePath, st.position, st.duration);
      }
      mpv.dispose();
      mpv = null;
    }
    mainWin = null;
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    await mainWin.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const indexHtml = path.join(__dirname, '..', '..', 'dist', 'index.html');
    await mainWin.loadFile(indexHtml);
  }

  addDiagnostic('info', 'app', 'Kistora started. Direct native decoding enabled — zero automatic conversion.');
}

app.whenReady().then(async () => {
  pendingOpenFiles = extractMediaPathsFromArgv(process.argv);
  await createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  mpv?.dispose();
  mpv = null;
  db?.close();
  db = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
