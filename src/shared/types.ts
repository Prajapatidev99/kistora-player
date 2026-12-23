import type { MediaKind } from './formats';

export interface EngineInfo {
  name: 'ffmpeg' | 'ffprobe' | 'mpv' | 'magick' | 'libraw';
  available: boolean;
  path: string | null;
  source: 'bundled' | 'path' | 'winget' | 'system' | 'missing';
  version: string | null;
  details?: string;
}

export interface EngineStatus {
  ffmpeg: EngineInfo;
  ffprobe: EngineInfo;
  mpv: EngineInfo;
  magick: EngineInfo;
  magickDelegates: string[];
  sqliteBackend: 'sql.js';
  platform: string;
  arch: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
}

export interface VideoStreamInfo {
  index: number;
  codecName: string;
  codecLongName?: string;
  profile?: string;
  level?: number;
  width: number;
  height: number;
  codedWidth?: number;
  codedHeight?: number;
  pixelFormat?: string;
  bitDepth?: number;
  frameRate?: number;
  avgFrameRateRaw?: string;
  rFrameRateRaw?: string;
  isVFR: boolean;
  bitrate?: number;
  colorSpace?: string;
  colorRange?: string;
  colorTransfer?: string;
  colorPrimaries?: string;
  rotation?: number;
  isHDR: boolean;
  hdrFormat?: string; // e.g. "HDR10", "HDR10+", "HLG", "Dolby Vision Profile 8.4"
  dolbyVision?: {
    profile: number;
    level?: number;
    compatibilityId?: number;
  };
  hdrMetadata?: {
    masteringDisplay?: string;
    maxCLL?: number;
    maxFALL?: number;
  };
  isDefault?: boolean;
  language?: string;
  title?: string;
  isCoverArt?: boolean;
}

export interface AudioStreamInfo {
  index: number;
  codecName: string;
  codecLongName?: string;
  profile?: string;
  sampleRate?: number;
  channels?: number;
  channelLayout?: string;
  bitDepth?: number;
  bitrate?: number;
  language?: string;
  title?: string;
  isDefault?: boolean;
}

export interface SubtitleStreamInfo {
  index: number;
  codecName: string;
  codecLongName?: string;
  language?: string;
  title?: string;
  isDefault?: boolean;
  isForced?: boolean;
}

export interface MediaInfo {
  filePath: string;
  fileName: string;
  extension: string;
  detectedKind: MediaKind;
  extensionMatchesContainer: boolean;
  fileSize: number;
  modifiedAt: number;
  containerFormat?: string;
  containerLongName?: string;
  duration?: number; // seconds
  bitrate?: number;
  creationTime?: string;
  deviceHint?: string; // e.g. "Apple iPhone", "Canon EOS", etc.
  isLivePhotoVideo?: boolean;
  isAppleProRAW?: boolean;
  isSlowMotion?: boolean;
  isCinematic?: boolean;
  videoStreams: VideoStreamInfo[];
  audioStreams: AudioStreamInfo[];
  subtitleStreams: SubtitleStreamInfo[];
  primaryVideo?: VideoStreamInfo;
  primaryAudio?: AudioStreamInfo;
  tags: Record<string, string>;
  selectedDecoder: string;
  hasEmbeddedCoverArt: boolean;
  imageMeta?: {
    width: number;
    height: number;
    format: string;
    colorSpace?: string;
    bitDepth?: number;
    hasAlpha?: boolean;
    isRAW?: boolean;
    isHEIF?: boolean;
    frameCount?: number;
    orientation?: number;
    exif: Record<string, string>;
    decoderUsed: string;
  };
  probeError?: string;
  unsupportedCodecWarning?: string;
}

export interface DecodedImagePayload {
  filePath: string;
  mime: string;
  dataUrl: string; // rendered from in-memory decoded bytes (zero disk copy of original!)
  width: number;
  height: number;
  originalFormat: string;
  decoderUsed: string;
  colorSpace?: string;
  bitDepth?: number;
  isRAW: boolean;
  isHEIF: boolean;
  rawPipeline?: string;
  frameCount?: number;
  exif: Record<string, string>;
  decodeTimeMs: number;
  error?: string;
}

export interface MpvTrack {
  id: number;
  type: 'video' | 'audio' | 'sub';
  title?: string;
  lang?: string;
  codec?: string;
  selected: boolean;
  external?: boolean;
  default?: boolean;
  forced?: boolean;
  channels?: number;
  sampleRate?: number;
  width?: number;
  height?: number;
  fps?: number;
}

export interface ChapterInfo {
  index: number;
  title: string;
  time: number;
}

export type AudioEqPreset = 'off' | 'bass' | 'vocal' | 'treble' | 'night';

export interface VideoEqSettings {
  brightness: number; // -50..50
  contrast: number;   // -50..50
  saturation: number; // -50..50
  gamma: number;      // -50..50
}

export interface SubtitleStyleSettings {
  fontSize: number;   // 24..72
  color: string;      // e.g. '#FFFFFF', '#FFE066', '#67E8F9'
  bgBox: boolean;
}

export interface PlaybackState {
  active: boolean;
  mode: 'none' | 'video' | 'audio';
  filePath: string | null;
  paused: boolean;
  idle: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  speed: number;
  hwdecCurrent: string | null;
  videoCodec: string | null;
  audioCodec: string | null;
  videoWidth: number;
  videoHeight: number;
  videoFps: number;
  pixelFormat: string | null;
  colorPrimaries: string | null;
  colorGamma: string | null;
  hdrActive: boolean;
  tracks: MpvTrack[];
  cacheBuffering: boolean;
  droppedFrames: number;
  voConfigured: boolean;
  fullscreen: boolean;
  rotation: number;
  aspectOverride: string;
  lastError: string | null;
  subtitleDelay: number;
  audioDelay: number;
  abLoopA: number | null;
  abLoopB: number | null;
  chapters: ChapterInfo[];
  currentChapter: number;
  videoEq: VideoEqSettings;
  audioEqPreset: AudioEqPreset;
  videoStats?: string;
}

export interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface LibraryItem {
  id: number;
  filePath: string;
  fileName: string;
  kind: MediaKind;
  extension: string;
  container?: string | null;
  codec?: string | null;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  fps?: number | null;
  bitDepth?: number | null;
  hdrFormat?: string | null;
  fileSize: number;
  deviceHint?: string | null;
  thumbnailPath?: string | null;
  lastPosition: number;
  lastOpenedAt: number | null;
  playCount: number;
  addedAt: number;
}

export interface Playlist {
  id: number;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  itemCount: number;
}

export interface PlaylistItem {
  id: number;
  playlistId: number;
  filePath: string;
  position: number;
  addedAt: number;
  media?: LibraryItem | null;
}

export interface WatchedFolder {
  id: number;
  folderPath: string;
  label: string;
  addedAt: number;
  lastScannedAt: number | null;
}

export interface FolderEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  kind: MediaKind;
  extension: string;
  size: number;
  modifiedAt: number;
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  hwdec: 'auto-safe' | 'd3d11va' | 'd3d11va-copy' | 'nvdec' | 'no';
  hdrMode: 'auto' | 'passthrough' | 'tone-map';
  gpuApi: 'd3d11' | 'vulkan' | 'auto';
  rememberPosition: boolean;
  autoplayNext: boolean;
  defaultVolume: number;
  seekStepSeconds: number;
  slideshowIntervalSeconds: number;
  rawQuality: 'high' | 'balanced';
  rawAutoBright: boolean;
  thumbnailCacheEnabled: boolean;
  defaultSubtitleLang: string;
  defaultAudioLang: string;
  showDiagnosticsOverlay: boolean;
  customFfmpegPath: string;
  customMpvPath: string;
  customMagickPath: string;
  // Privacy & Cache safety
  incognitoMode: boolean;
  thumbnailCacheLimitMB: number;
  // Audio EQ & Subtitle styling
  audioEqPreset: AudioEqPreset;
  subFontSize: number;
  subColor: string;
  subBgBox: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  hwdec: 'auto-safe',
  hdrMode: 'auto',
  gpuApi: 'd3d11',
  rememberPosition: true,
  autoplayNext: true,
  defaultVolume: 100,
  seekStepSeconds: 5,
  slideshowIntervalSeconds: 4,
  rawQuality: 'high',
  rawAutoBright: true,
  thumbnailCacheEnabled: true,
  defaultSubtitleLang: 'eng',
  defaultAudioLang: 'eng',
  showDiagnosticsOverlay: false,
  customFfmpegPath: '',
  customMpvPath: '',
  customMagickPath: '',
  incognitoMode: false,
  thumbnailCacheLimitMB: 250,
  audioEqPreset: 'off',
  subFontSize: 44,
  subColor: '#FFFFFF',
  subBgBox: false,
};

export interface HashVerificationResult {
  filePath: string;
  sha256: string;
  fileSize: number;
  modifiedAt: number;
  timestamp: number;
}

export interface DiagnosticLogEntry {
  timestamp: number;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
}

export interface PlayerBridgeAPI {
  // Files & dialogs
  openFilesDialog: (filterKind?: 'all' | 'video' | 'image' | 'audio' | 'subtitle') => Promise<string[]>;
  openFolderDialog: () => Promise<string | null>;
  revealInExplorer: (filePath: string) => Promise<void>;
  getPathForFile: (file: File) => string;

  // Smart media detection & metadata
  probeMedia: (filePath: string) => Promise<MediaInfo>;
  getThumbnail: (filePath: string) => Promise<string | null>;
  computeFileHash: (filePath: string) => Promise<HashVerificationResult>;
  getAudioArtwork: (filePath: string) => Promise<string | null>;

  // Native image decoding (HEIC, HEIF, ProRAW, DNG, RAW, JXL, TIFF, PSD, etc.)
  decodeImage: (filePath: string, options?: { maxDimension?: number; autoBright?: boolean }) => Promise<DecodedImagePayload>;
  listSiblingImages: (filePath: string) => Promise<string[]>;
  listSiblingMedia: (filePath: string, kind: 'video' | 'audio') => Promise<string[]>;

  // Native video & audio playback (mpv / libmpv)
  playMedia: (filePath: string, options?: { mode: 'video' | 'audio'; startPosition?: number }) => Promise<{ ok: boolean; error?: string }>;
  stopPlayback: () => Promise<void>;
  togglePause: () => Promise<void>;
  setPaused: (paused: boolean) => Promise<void>;
  seekTo: (seconds: number, absolute?: boolean) => Promise<void>;
  frameStep: (direction: 'forward' | 'backward') => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  toggleMute: () => Promise<void>;
  setSpeed: (speed: number) => Promise<void>;
  selectTrack: (type: 'audio' | 'sub' | 'video', id: number | 'no') => Promise<void>;
  loadExternalSubtitle: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  setSubtitleDelay: (seconds: number) => Promise<void>;
  setAudioDelay: (seconds: number) => Promise<void>;
  setRotation: (degrees: number) => Promise<void>;
  setAspectRatio: (ratio: string) => Promise<void>;
  setAbLoop: (point: 'a' | 'b' | 'clear') => Promise<void>;
  setVideoEq: (eq: Partial<VideoEqSettings>) => Promise<void>;
  setAudioEqPreset: (preset: AudioEqPreset) => Promise<void>;
  setSubtitleStyle: (style: Partial<SubtitleStyleSettings>) => Promise<void>;
  jumpChapter: (index: number) => Promise<void>;
  takeScreenshot: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  updateViewportRect: (rect: ViewportRect) => Promise<void>;
  setVideoWindowVisible: (visible: boolean) => Promise<void>;
  getPlaybackState: () => Promise<PlaybackState>;

  // Window controls
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;

  // Library, recent, search, playlists, folders (SQLite)
  getLibrary: (filter?: { kind?: MediaKind | 'all'; search?: string; limit?: number }) => Promise<LibraryItem[]>;
  getRecent: (limit?: number) => Promise<LibraryItem[]>;
  removeFromLibrary: (filePath: string) => Promise<void>;
  clearRecent: () => Promise<void>;
  getPlaylists: () => Promise<Playlist[]>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  renamePlaylist: (id: number, name: string) => Promise<void>;
  deletePlaylist: (id: number) => Promise<void>;
  getPlaylistItems: (playlistId: number) => Promise<PlaylistItem[]>;
  addToPlaylist: (playlistId: number, filePath: string) => Promise<void>;
  removeFromPlaylist: (itemId: number) => Promise<void>;
  getWatchedFolders: () => Promise<WatchedFolder[]>;
  addWatchedFolder: (folderPath: string) => Promise<WatchedFolder>;
  removeWatchedFolder: (id: number) => Promise<void>;
  browseFolder: (folderPath: string) => Promise<{ entries: FolderEntry[]; parent: string | null; error?: string }>;
  scanFolder: (folderPath: string) => Promise<{ scanned: number; added: number; files: string[] }>;

  // Settings, diagnostics, engine status, Windows integration
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  getEngineStatus: () => Promise<EngineStatus>;
  getDiagnostics: () => Promise<DiagnosticLogEntry[]>;
  clearDiagnostics: () => Promise<void>;
  clearThumbnailCache: () => Promise<{ clearedBytes: number }>;
  clearAllAppData: () => Promise<{ clearedBytes: number }>;
  getWindowsIntegrationInfo: () => Promise<{
    isPackaged: boolean;
    executablePath: string;
    supportedExtensionsCount: number;
    fileAssociationScriptPath: string | null;
  }>;

  // Events from main process
  onPlaybackState: (cb: (state: PlaybackState) => void) => () => void;
  onOpenExternalFiles: (cb: (filePaths: string[]) => void) => () => void;
  onFullscreenChanged: (cb: (isFullscreen: boolean) => void) => () => void;
  onVideoSurfaceEvent: (cb: (evt: { type: 'click' | 'dblclick' | 'wheel-up' | 'wheel-down' | 'key'; key?: string }) => void) => () => void;
  onDiagnostic: (cb: (entry: DiagnosticLogEntry) => void) => () => void;
  onWindowStateChanged: (cb: (state: { maximized: boolean }) => void) => () => void;
  onPlaybackEnded: (cb: (info: { filePath: string | null; reason: string }) => void) => () => void;
}
