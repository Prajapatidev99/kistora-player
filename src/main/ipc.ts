import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, shell, app } from 'electron';
import {
  ALL_MEDIA_EXTENSIONS,
  ALL_MEDIA_SET,
  AUDIO_EXTENSIONS,
  AUDIO_SET,
  classifyByExtension,
  getExtension,
  IMAGE_EXTENSIONS,
  IMAGE_SET,
  SUBTITLE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  VIDEO_SET,
} from '../shared/formats';
import type {
  AppSettings,
  AudioEqPreset,
  DiagnosticLogEntry,
  FolderEntry,
  SubtitleStyleSettings,
  VideoEqSettings,
  ViewportRect,
} from '../shared/types';
import { LocalDatabase } from './db/database';
import { getEngineStatus } from './native/engine-resolver';
import { probeMediaFile } from './native/ffprobe';
import { computeFileSha256 } from './native/hash';
import { decodeImageInMemory, extractAudioArtwork } from './native/image-decoder';
import { MpvController } from './native/mpv-controller';
import { clearThumbnailCache, generateThumbnail } from './native/thumbnail';
import { sanitizeErrorMessage, validateLocalPath } from './security';
import { ensureWindowsAssociationScript } from './windows-integration';

export interface IpcContext {
  mainWin: BrowserWindow;
  db: LocalDatabase;
  mpv: MpvController;
  diagnostics: DiagnosticLogEntry[];
  addDiagnostic: (level: 'info' | 'warn' | 'error', source: string, message: string) => void;
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const { mainWin, db, mpv, diagnostics, addDiagnostic } = ctx;

  // Files & dialogs
  ipcMain.handle('dialog:openFiles', async (_evt, filterKind: string = 'all') => {
    const filters =
      filterKind === 'video'
        ? [{ name: 'Video Files', extensions: [...VIDEO_EXTENSIONS] }, { name: 'All Files', extensions: ['*'] }]
        : filterKind === 'image'
          ? [{ name: 'Image & RAW Files', extensions: [...IMAGE_EXTENSIONS] }, { name: 'All Files', extensions: ['*'] }]
          : filterKind === 'audio'
            ? [{ name: 'Audio Files', extensions: [...AUDIO_EXTENSIONS] }, { name: 'All Files', extensions: ['*'] }]
            : filterKind === 'subtitle'
              ? [{ name: 'Subtitle Files', extensions: [...SUBTITLE_EXTENSIONS] }, { name: 'All Files', extensions: ['*'] }]
              : [
                  { name: 'All Media Files', extensions: ALL_MEDIA_EXTENSIONS },
                  { name: 'Video Files', extensions: [...VIDEO_EXTENSIONS] },
                  { name: 'Image & RAW Files', extensions: [...IMAGE_EXTENSIONS] },
                  { name: 'Audio Files', extensions: [...AUDIO_EXTENSIONS] },
                  { name: 'All Files', extensions: ['*'] },
                ];

    const result = await dialog.showOpenDialog(mainWin, {
      title: 'Open Media File(s)',
      properties: filterKind === 'subtitle' ? ['openFile'] : ['openFile', 'multiSelections'],
      filters,
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog(mainWin, {
      title: 'Select Media Folder',
      properties: ['openDirectory'],
    });
    return result.canceled ? null : result.filePaths[0] || null;
  });

  ipcMain.handle('shell:revealInExplorer', async (_evt, filePath: string) => {
    const valid = validateLocalPath(filePath, { mustExist: true });
    shell.showItemInFolder(valid);
  });

  // Smart Media Detection & Metadata
  ipcMain.handle('media:probe', async (_evt, filePath: string) => {
    const settings = db.getSettings();
    const info = await probeMediaFile(filePath, settings);
    if (!settings.incognitoMode) {
      db.upsertMediaInfo(info, false);
    }
    if (info.probeError) {
      addDiagnostic('warn', 'ffprobe', `${info.fileName}: ${info.probeError}`);
    }
    return info;
  });

  ipcMain.handle('media:thumbnail', async (_evt, filePath: string) => {
    const settings = db.getSettings();
    return generateThumbnail(filePath, settings);
  });

  ipcMain.handle('media:hash', async (_evt, filePath: string) => {
    const res = await computeFileSha256(filePath);
    addDiagnostic('info', 'integrity', `SHA-256 verified for ${path.basename(res.filePath)}: ${res.sha256.slice(0, 16)}...`);
    return res;
  });

  ipcMain.handle('media:audioArtwork', async (_evt, filePath: string) => {
    return extractAudioArtwork(filePath, db.getSettings());
  });

  // Image Decoding (in-memory, zero modification to original)
  ipcMain.handle(
    'image:decode',
    async (_evt, filePath: string, options?: { maxDimension?: number; autoBright?: boolean }) => {
      const settings = db.getSettings();
      const res = await decodeImageInMemory(filePath, options, settings);
      if (res.error) {
        addDiagnostic('error', 'image-decoder', `${path.basename(filePath)}: ${res.error}`);
      } else if (!settings.incognitoMode) {
        // Record image as opened
        try {
          const info = await probeMediaFile(filePath, settings);
          db.upsertMediaInfo(info, true);
        } catch {
          // ignore
        }
      }
      return res;
    }
  );

  ipcMain.handle('image:listSiblings', async (_evt, filePath: string) => {
    const valid = validateLocalPath(filePath, { mustExist: true, mustBeFile: true });
    const dir = path.dirname(valid);
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && IMAGE_SET.has(getExtension(e.name)))
        .map((e) => path.join(dir, e.name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    } catch {
      return [valid];
    }
  });

  ipcMain.handle('media:listSiblings', async (_evt, filePath: string, kind: 'video' | 'audio') => {
    const valid = validateLocalPath(filePath, { mustExist: true, mustBeFile: true });
    const dir = path.dirname(valid);
    const set = kind === 'audio' ? AUDIO_SET : VIDEO_SET;
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && set.has(getExtension(e.name)))
        .map((e) => path.join(dir, e.name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    } catch {
      return [valid];
    }
  });

  // Playback via native mpv / libmpv
  ipcMain.handle(
    'player:play',
    async (_evt, filePath: string, options?: { mode: 'video' | 'audio'; startPosition?: number }) => {
      const valid = validateLocalPath(filePath, { mustExist: true, mustBeFile: true });
      const settings = db.getSettings();

      // Probe & update library (skipped in Private/Incognito mode)
      const info = await probeMediaFile(valid, settings);
      if (!settings.incognitoMode) {
        db.upsertMediaInfo(info, true);
      }

      const mode =
        options?.mode ||
        (info.detectedKind === 'audio' ? 'audio' : 'video');

      let startPos = options?.startPosition;
      if (startPos == null && settings.rememberPosition && !settings.incognitoMode) {
        const lastPos = db.getLastPosition(valid);
        if (lastPos > 3 && (!info.duration || lastPos < info.duration - 10)) {
          startPos = lastPos;
        }
      }

      const res = await mpv.play(valid, { mode, startPosition: startPos });
      if (!res.ok) {
        addDiagnostic('error', 'mpv', `${path.basename(valid)}: ${res.error}`);
      } else {
        addDiagnostic(
          'info',
          'mpv',
          `Playing ${path.basename(valid)} (${mode}, decoder=${info.selectedDecoder})`
        );
      }
      return res;
    }
  );

  ipcMain.handle('player:stop', async () => {
    const st = mpv.getState();
    const settings = db.getSettings();
    if (!settings.incognitoMode && st.filePath && st.position > 0) {
      db.updatePlaybackPosition(st.filePath, st.position, st.duration);
    }
    await mpv.stop();
  });

  ipcMain.handle('player:togglePause', async () => mpv.togglePause());
  ipcMain.handle('player:setPaused', async (_evt, paused: boolean) => mpv.setPaused(Boolean(paused)));
  ipcMain.handle('player:seek', async (_evt, seconds: number, absolute = true) =>
    mpv.seek(Number(seconds) || 0, Boolean(absolute))
  );
  ipcMain.handle('player:frameStep', async (_evt, direction: 'forward' | 'backward') =>
    mpv.frameStep(direction === 'backward' ? 'backward' : 'forward')
  );
  ipcMain.handle('player:setVolume', async (_evt, volume: number) => mpv.setVolume(Number(volume)));
  ipcMain.handle('player:toggleMute', async () => mpv.toggleMute());
  ipcMain.handle('player:setSpeed', async (_evt, speed: number) => mpv.setSpeed(Number(speed)));
  ipcMain.handle('player:selectTrack', async (_evt, type: 'audio' | 'sub' | 'video', id: number | 'no') =>
    mpv.selectTrack(type, id)
  );
  ipcMain.handle('player:loadSubtitle', async (_evt, filePath: string) => mpv.loadExternalSubtitle(filePath));
  ipcMain.handle('player:setSubtitleDelay', async (_evt, seconds: number) => mpv.setSubtitleDelay(Number(seconds)));
  ipcMain.handle('player:setAudioDelay', async (_evt, seconds: number) => mpv.setAudioDelay(Number(seconds)));
  ipcMain.handle('player:setRotation', async (_evt, degrees: number) => mpv.setRotation(Number(degrees)));
  ipcMain.handle('player:setAspectRatio', async (_evt, ratio: string) => mpv.setAspectRatio(String(ratio)));
  ipcMain.handle('player:setAbLoop', async (_evt, point: 'a' | 'b' | 'clear') => mpv.setAbLoop(point));
  ipcMain.handle('player:setVideoEq', async (_evt, eq: Partial<VideoEqSettings>) => mpv.setVideoEq(eq));
  ipcMain.handle('player:setAudioEq', async (_evt, preset: AudioEqPreset) => {
    db.updateSettings({ audioEqPreset: preset });
    await mpv.setAudioEqPreset(preset);
  });
  ipcMain.handle('player:setSubtitleStyle', async (_evt, style: Partial<SubtitleStyleSettings>) => {
    const patch: Partial<AppSettings> = {};
    if (typeof style.fontSize === 'number') patch.subFontSize = style.fontSize;
    if (typeof style.color === 'string') patch.subColor = style.color;
    if (typeof style.bgBox === 'boolean') patch.subBgBox = style.bgBox;
    if (Object.keys(patch).length > 0) db.updateSettings(patch);
    await mpv.setSubtitleStyle(style);
  });
  ipcMain.handle('player:jumpChapter', async (_evt, index: number) => mpv.jumpChapter(Number(index)));
  ipcMain.handle('player:screenshot', async () => mpv.takeScreenshot());
  ipcMain.handle('player:updateViewport', async (_evt, rect: ViewportRect) => mpv.updateViewportRect(rect));
  ipcMain.handle('player:setVideoVisible', async (_evt, visible: boolean) => mpv.setVideoWindowVisible(Boolean(visible)));
  ipcMain.handle('player:getState', async () => mpv.getState());

  // Window controls
  ipcMain.handle('window:toggleFullscreen', async () => {
    const next = !mainWin.isFullScreen();
    mainWin.setFullScreen(next);
    mpv.setFullscreenState(next);
    return next;
  });
  ipcMain.handle('window:isFullscreen', async () => mainWin.isFullScreen());
  ipcMain.handle('window:minimize', async () => mainWin.minimize());
  ipcMain.handle('window:maximize', async () => {
    if (mainWin.isMaximized()) mainWin.unmaximize();
    else mainWin.maximize();
  });
  ipcMain.handle('window:isMaximized', async () => mainWin.isMaximized());
  ipcMain.handle('window:close', async () => mainWin.close());

  // Library, Recent, Playlists, Folders
  ipcMain.handle('db:getLibrary', async (_evt, filter) => db.getLibrary(filter));
  ipcMain.handle('db:getRecent', async (_evt, limit?: number) => db.getRecent(limit));
  ipcMain.handle('db:removeFromLibrary', async (_evt, filePath: string) => db.removeFromLibrary(filePath));
  ipcMain.handle('db:clearRecent', async () => db.clearRecent());
  ipcMain.handle('db:getPlaylists', async () => db.getPlaylists());
  ipcMain.handle('db:createPlaylist', async (_evt, name: string, description?: string) =>
    db.createPlaylist(name, description)
  );
  ipcMain.handle('db:renamePlaylist', async (_evt, id: number, name: string) => db.renamePlaylist(id, name));
  ipcMain.handle('db:deletePlaylist', async (_evt, id: number) => db.deletePlaylist(id));
  ipcMain.handle('db:getPlaylistItems', async (_evt, playlistId: number) => db.getPlaylistItems(playlistId));
  ipcMain.handle('db:addToPlaylist', async (_evt, playlistId: number, filePath: string) =>
    db.addToPlaylist(playlistId, filePath)
  );
  ipcMain.handle('db:removeFromPlaylist', async (_evt, itemId: number) => db.removeFromPlaylist(itemId));
  ipcMain.handle('db:getWatchedFolders', async () => db.getWatchedFolders());
  ipcMain.handle('db:addWatchedFolder', async (_evt, folderPath: string) => {
    const valid = validateLocalPath(folderPath, { mustExist: true, mustBeDirectory: true });
    return db.addWatchedFolder(valid);
  });
  ipcMain.handle('db:removeWatchedFolder', async (_evt, id: number) => db.removeWatchedFolder(id));

  ipcMain.handle('fs:browseFolder', async (_evt, folderPath: string) => {
    try {
      const valid = validateLocalPath(folderPath, { mustExist: true, mustBeDirectory: true });
      const dirents = await fs.promises.readdir(valid, { withFileTypes: true });
      const entries: FolderEntry[] = [];
      for (const d of dirents) {
        if (d.name.startsWith('.')) continue;
        const full = path.join(valid, d.name);
        try {
          const st = await fs.promises.stat(full);
          if (d.isDirectory()) {
            entries.push({
              name: d.name,
              path: full,
              isDirectory: true,
              kind: 'unknown',
              extension: '',
              size: 0,
              modifiedAt: st.mtimeMs,
            });
          } else if (d.isFile()) {
            const ext = getExtension(d.name);
            if (ALL_MEDIA_SET.has(ext)) {
              entries.push({
                name: d.name,
                path: full,
                isDirectory: false,
                kind: classifyByExtension(d.name),
                extension: ext,
                size: st.size,
                modifiedAt: st.mtimeMs,
              });
            }
          }
        } catch {
          // skip unreadable entries
        }
      }
      entries.sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      });
      const parent = path.dirname(valid);
      return { entries, parent: parent === valid ? null : parent };
    } catch (err) {
      return { entries: [], parent: null, error: sanitizeErrorMessage(err) };
    }
  });

  ipcMain.handle('fs:scanFolder', async (_evt, folderPath: string) => {
    const valid = validateLocalPath(folderPath, { mustExist: true, mustBeDirectory: true });
    const settings = db.getSettings();
    const files: string[] = [];

    const walk = async (dir: string, depth: number) => {
      if (depth > 4 || files.length >= 250) return;
      try {
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });
        for (const e of entries) {
          if (files.length >= 250) break;
          const full = path.join(dir, e.name);
          if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') {
            await walk(full, depth + 1);
          } else if (e.isFile() && ALL_MEDIA_SET.has(getExtension(e.name))) {
            files.push(full);
          }
        }
      } catch {
        // ignore unreadable subdirectories
      }
    };

    await walk(valid, 0);
    let added = 0;
    for (const f of files.slice(0, 60)) {
      try {
        const info = await probeMediaFile(f, settings);
        db.upsertMediaInfo(info, false);
        added++;
      } catch {
        // ignore
      }
    }
    db.markFolderScanned(valid);
    addDiagnostic('info', 'scanner', `Scanned ${valid}: found ${files.length} media files, indexed ${added}`);
    return { scanned: files.length, added, files };
  });

  // Settings, Diagnostics, Engine Status, Windows Integration
  ipcMain.handle('settings:get', async () => db.getSettings());
  ipcMain.handle('settings:update', async (_evt, partial: Partial<AppSettings>) => {
    const updated = db.updateSettings(partial);
    mpv.updateSettings(updated);
    return updated;
  });

  ipcMain.handle('engines:status', async () => getEngineStatus(db.getSettings()));
  ipcMain.handle('diagnostics:get', async () => [...diagnostics]);
  ipcMain.handle('diagnostics:clear', async () => {
    diagnostics.length = 0;
  });
  ipcMain.handle('cache:clearThumbnails', async () => clearThumbnailCache());
  ipcMain.handle('app:clearAllData', async () => {
    db.clearAllData();
    diagnostics.length = 0;
    return clearThumbnailCache();
  });

  ipcMain.handle('windows:integrationInfo', async () => {
    const scriptPath = ensureWindowsAssociationScript();
    return {
      isPackaged: app.isPackaged,
      executablePath: process.execPath,
      supportedExtensionsCount: ALL_MEDIA_EXTENSIONS.length,
      fileAssociationScriptPath: scriptPath,
    };
  });
}
