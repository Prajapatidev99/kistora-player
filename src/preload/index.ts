import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { DiagnosticLogEntry, PlaybackState, PlayerBridgeAPI } from '../shared/types';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const api: PlayerBridgeAPI = {
  // Files & dialogs
  openFilesDialog: (filterKind) => ipcRenderer.invoke('dialog:openFiles', filterKind),
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),
  revealInExplorer: (filePath) => ipcRenderer.invoke('shell:revealInExplorer', filePath),
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  // Smart media detection
  probeMedia: (filePath) => ipcRenderer.invoke('media:probe', filePath),
  getThumbnail: (filePath) => ipcRenderer.invoke('media:thumbnail', filePath),
  computeFileHash: (filePath) => ipcRenderer.invoke('media:hash', filePath),
  getAudioArtwork: (filePath) => ipcRenderer.invoke('media:audioArtwork', filePath),

  // Image decoding
  decodeImage: (filePath, options) => ipcRenderer.invoke('image:decode', filePath, options),
  listSiblingImages: (filePath) => ipcRenderer.invoke('image:listSiblings', filePath),
  listSiblingMedia: (filePath, kind) => ipcRenderer.invoke('media:listSiblings', filePath, kind),

  // Playback
  playMedia: (filePath, options) => ipcRenderer.invoke('player:play', filePath, options),
  stopPlayback: () => ipcRenderer.invoke('player:stop'),
  togglePause: () => ipcRenderer.invoke('player:togglePause'),
  setPaused: (paused) => ipcRenderer.invoke('player:setPaused', paused),
  seekTo: (seconds, absolute = true) => ipcRenderer.invoke('player:seek', seconds, absolute),
  frameStep: (direction) => ipcRenderer.invoke('player:frameStep', direction),
  setVolume: (volume) => ipcRenderer.invoke('player:setVolume', volume),
  toggleMute: () => ipcRenderer.invoke('player:toggleMute'),
  setSpeed: (speed) => ipcRenderer.invoke('player:setSpeed', speed),
  selectTrack: (type, id) => ipcRenderer.invoke('player:selectTrack', type, id),
  loadExternalSubtitle: (filePath) => ipcRenderer.invoke('player:loadSubtitle', filePath),
  setSubtitleDelay: (seconds) => ipcRenderer.invoke('player:setSubtitleDelay', seconds),
  setAudioDelay: (seconds) => ipcRenderer.invoke('player:setAudioDelay', seconds),
  setRotation: (degrees) => ipcRenderer.invoke('player:setRotation', degrees),
  setAspectRatio: (ratio) => ipcRenderer.invoke('player:setAspectRatio', ratio),
  setAbLoop: (point) => ipcRenderer.invoke('player:setAbLoop', point),
  setVideoEq: (eq) => ipcRenderer.invoke('player:setVideoEq', eq),
  setAudioEqPreset: (preset) => ipcRenderer.invoke('player:setAudioEq', preset),
  setSubtitleStyle: (style) => ipcRenderer.invoke('player:setSubtitleStyle', style),
  jumpChapter: (index) => ipcRenderer.invoke('player:jumpChapter', index),
  takeScreenshot: () => ipcRenderer.invoke('player:screenshot'),
  updateViewportRect: (rect) => ipcRenderer.invoke('player:updateViewport', rect),
  setVideoWindowVisible: (visible) => ipcRenderer.invoke('player:setVideoVisible', visible),
  getPlaybackState: () => ipcRenderer.invoke('player:getState'),

  // Window controls
  toggleFullscreen: () => ipcRenderer.invoke('window:toggleFullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:isFullscreen'),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),

  // Library, recent, playlists, folders
  getLibrary: (filter) => ipcRenderer.invoke('db:getLibrary', filter),
  getRecent: (limit) => ipcRenderer.invoke('db:getRecent', limit),
  removeFromLibrary: (filePath) => ipcRenderer.invoke('db:removeFromLibrary', filePath),
  clearRecent: () => ipcRenderer.invoke('db:clearRecent'),
  getPlaylists: () => ipcRenderer.invoke('db:getPlaylists'),
  createPlaylist: (name, description) => ipcRenderer.invoke('db:createPlaylist', name, description),
  renamePlaylist: (id, name) => ipcRenderer.invoke('db:renamePlaylist', id, name),
  deletePlaylist: (id) => ipcRenderer.invoke('db:deletePlaylist', id),
  getPlaylistItems: (playlistId) => ipcRenderer.invoke('db:getPlaylistItems', playlistId),
  addToPlaylist: (playlistId, filePath) => ipcRenderer.invoke('db:addToPlaylist', playlistId, filePath),
  removeFromPlaylist: (itemId) => ipcRenderer.invoke('db:removeFromPlaylist', itemId),
  getWatchedFolders: () => ipcRenderer.invoke('db:getWatchedFolders'),
  addWatchedFolder: (folderPath) => ipcRenderer.invoke('db:addWatchedFolder', folderPath),
  removeWatchedFolder: (id) => ipcRenderer.invoke('db:removeWatchedFolder', id),
  browseFolder: (folderPath) => ipcRenderer.invoke('fs:browseFolder', folderPath),
  scanFolder: (folderPath) => ipcRenderer.invoke('fs:scanFolder', folderPath),

  // Settings, diagnostics, engine status
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  getEngineStatus: () => ipcRenderer.invoke('engines:status'),
  getDiagnostics: () => ipcRenderer.invoke('diagnostics:get'),
  clearDiagnostics: () => ipcRenderer.invoke('diagnostics:clear'),
  clearThumbnailCache: () => ipcRenderer.invoke('cache:clearThumbnails'),
  clearAllAppData: () => ipcRenderer.invoke('app:clearAllData'),
  getWindowsIntegrationInfo: () => ipcRenderer.invoke('windows:integrationInfo'),

  // Events
  onPlaybackState: (cb) => subscribe<PlaybackState>('player:state', cb),
  onOpenExternalFiles: (cb) => subscribe<string[]>('files:openExternal', cb),
  onFullscreenChanged: (cb) => subscribe<boolean>('window:fullscreenChanged', cb),
  onVideoSurfaceEvent: (cb) =>
    subscribe<{ type: 'click' | 'dblclick' | 'wheel-up' | 'wheel-down' | 'key'; key?: string }>(
      'player:surfaceEvent',
      cb
    ),
  onDiagnostic: (cb) => subscribe<DiagnosticLogEntry>('diagnostic:entry', cb),
  onWindowStateChanged: (cb) => subscribe<{ maximized: boolean }>('window:stateChanged', cb),
  onPlaybackEnded: (cb) => subscribe<{ filePath: string | null; reason: string }>('player:ended', cb),
};

contextBridge.exposeInMainWorld('ump', api);
