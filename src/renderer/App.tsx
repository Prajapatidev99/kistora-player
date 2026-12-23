import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import {
  type AppSettings,
  DEFAULT_SETTINGS,
  type DecodedImagePayload,
  type DiagnosticLogEntry,
  type EngineStatus,
  type LibraryItem,
  type MediaInfo,
  type PlaybackState,
  type Playlist,
} from '../shared/types';
import { AudioPlayerView } from './components/AudioPlayerView';
import { FoldersView } from './components/FoldersView';
import { HomeView } from './components/HomeView';
import { ImageViewerView } from './components/ImageViewerView';
import { MediaGrid } from './components/MediaGrid';
import { MediaInfoDrawer } from './components/MediaInfoDrawer';
import { PlaylistsView } from './components/PlaylistsView';
import { SettingsView } from './components/SettingsView';
import { type NavSection, Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoPlayerView } from './components/VideoPlayerView';

const EMPTY_PLAYBACK: PlaybackState = {
  active: false,
  mode: 'none',
  filePath: null,
  paused: true,
  idle: true,
  position: 0,
  duration: 0,
  volume: 100,
  muted: false,
  speed: 1,
  hwdecCurrent: null,
  videoCodec: null,
  audioCodec: null,
  videoWidth: 0,
  videoHeight: 0,
  videoFps: 0,
  pixelFormat: null,
  colorPrimaries: null,
  colorGamma: null,
  hdrActive: false,
  tracks: [],
  cacheBuffering: false,
  droppedFrames: 0,
  voConfigured: false,
  fullscreen: false,
  rotation: 0,
  aspectOverride: 'auto',
  lastError: null,
  subtitleDelay: 0,
  audioDelay: 0,
  abLoopA: null,
  abLoopB: null,
  chapters: [],
  currentChapter: -1,
  videoEq: { brightness: 0, contrast: 0, saturation: 0, gamma: 0 },
  audioEqPreset: 'off',
};

export default function App() {
  const [nav, setNav] = useState<NavSection>('home');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [recent, setRecent] = useState<LibraryItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticLogEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [showDiagOverlay, setShowDiagOverlay] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Active media state
  const [playback, setPlayback] = useState<PlaybackState>(EMPTY_PLAYBACK);
  const [activeMediaInfo, setActiveMediaInfo] = useState<MediaInfo | null>(null);
  const [activeImagePath, setActiveImagePath] = useState<string | null>(null);
  const [imageSiblings, setImageSiblings] = useState<string[]>([]);
  const [imageExif, setImageExif] = useState<Record<string, string> | undefined>(undefined);
  const [imageDecoderLabel, setImageDecoderLabel] = useState<string | undefined>(undefined);

  // Playback queue
  const [queue, setQueue] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  // Theme resolution
  const resolvedTheme: 'dark' | 'light' = useMemo(() => {
    if (settings.theme === 'system') {
      return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  // Initial load
  const refreshLibrary = useCallback(async () => {
    const [lib, rec, pls] = await Promise.all([
      window.ump.getLibrary({ limit: 300 }),
      window.ump.getRecent(40),
      window.ump.getPlaylists(),
    ]);
    setLibrary(lib);
    setRecent(rec);
    setPlaylists(pls);
  }, []);

  useEffect(() => {
    void window.ump.getSettings().then((s) => {
      setSettings(s);
      setShowDiagOverlay(s.showDiagnosticsOverlay);
    });
    void window.ump.getEngineStatus().then(setEngineStatus);
    void window.ump.getDiagnostics().then(setDiagnostics);
    void window.ump.getPlaybackState().then(setPlayback);
    void window.ump.isMaximized().then(setMaximized);
    void window.ump.isFullscreen().then(setFullscreen);
    void refreshLibrary();
  }, [refreshLibrary]);

  // Open a file using smart detection (never trusts extension alone!)
  const openFile = useCallback(
    async (filePath: string, queueCtx?: { list: string[]; index: number }) => {
      if (queueCtx) {
        setQueue(queueCtx.list);
        setQueueIndex(queueCtx.index);
      }
      const info = await window.ump.probeMedia(filePath);
      setActiveMediaInfo(info);
      setImageExif(undefined);
      setImageDecoderLabel(undefined);

      if (info.detectedKind === 'image') {
        await window.ump.stopPlayback();
        setActiveImagePath(info.filePath);
        setNav('player-image');
        const siblings = await window.ump.listSiblingImages(info.filePath);
        setImageSiblings(siblings);
      } else if (info.detectedKind === 'audio') {
        setActiveImagePath(null);
        setNav('player-audio');
        await window.ump.playMedia(info.filePath, { mode: 'audio' });
        if (!queueCtx) {
          const siblings = await window.ump.listSiblingMedia(info.filePath, 'audio');
          if (siblings.length > 0) {
            setQueue(siblings);
            setQueueIndex(Math.max(0, siblings.findIndex((p) => p.toLowerCase() === info.filePath.toLowerCase())));
          }
        }
      } else {
        setActiveImagePath(null);
        // Navigate FIRST so VideoPlayerView mounts and reports exact viewport bounds before mpv renders frame 1
        setNav('player-video');
        await window.ump.playMedia(info.filePath, { mode: 'video' });
        if (!queueCtx) {
          const siblings = await window.ump.listSiblingMedia(info.filePath, 'video');
          if (siblings.length > 0) {
            setQueue(siblings);
            setQueueIndex(Math.max(0, siblings.findIndex((p) => p.toLowerCase() === info.filePath.toLowerCase())));
          }
        }
      }

      void refreshLibrary();
    },
    [refreshLibrary]
  );

  // Open multiple files (sets up queue cleanly)
  const openFiles = useCallback(
    async (filePaths: string[]) => {
      if (filePaths.length === 0) return;
      await openFile(filePaths[0], { list: filePaths, index: 0 });
    },
    [openFile]
  );

  const handleOpenDialog = useCallback(
    async (kind: 'all' | 'video' | 'image' | 'audio' = 'all') => {
      const picked = await window.ump.openFilesDialog(kind);
      if (picked.length > 0) {
        await openFiles(picked);
      }
    },
    [openFiles]
  );

  const handleOpenFolderDialog = useCallback(async () => {
    const dir = await window.ump.openFolderDialog();
    if (!dir) return;
    await window.ump.addWatchedFolder(dir);
    setNav('folders');
  }, []);

  const handleOpenExternalSubtitle = useCallback(async () => {
    const picked = await window.ump.openFilesDialog('subtitle');
    if (picked[0]) {
      await window.ump.loadExternalSubtitle(picked[0]);
    }
  }, []);

  const playNextInQueue = useCallback(() => {
    if (queue.length <= 1 || queueIndex < 0) return;
    const nextIdx = (queueIndex + 1) % queue.length;
    void openFile(queue[nextIdx], { list: queue, index: nextIdx });
  }, [queue, queueIndex, openFile]);

  const playPrevInQueue = useCallback(() => {
    if (queue.length <= 1 || queueIndex < 0) return;
    const prevIdx = (queueIndex - 1 + queue.length) % queue.length;
    void openFile(queue[prevIdx], { list: queue, index: prevIdx });
  }, [queue, queueIndex, openFile]);

  // Subscriptions from main process
  useEffect(() => {
    const unsubState = window.ump.onPlaybackState((st) => setPlayback(st));
    const unsubFs = window.ump.onFullscreenChanged((fs) => setFullscreen(fs));
    const unsubWin = window.ump.onWindowStateChanged((w) => setMaximized(w.maximized));
    const unsubDiag = window.ump.onDiagnostic((entry) => {
      setDiagnostics((prev) => [...prev.slice(-249), entry]);
    });
    const unsubExternal = window.ump.onOpenExternalFiles((paths) => {
      void openFiles(paths);
    });
    const unsubEnded = window.ump.onPlaybackEnded(() => {
      if (settings.autoplayNext && queue.length > 1 && queueIndex >= 0 && queueIndex < queue.length - 1) {
        playNextInQueue();
      }
    });
    const unsubSurface = window.ump.onVideoSurfaceEvent((evt) => {
      if (evt.type === 'click') {
        void window.ump.togglePause();
      } else if (evt.type === 'dblclick') {
        void window.ump.toggleFullscreen();
      } else if (evt.type === 'wheel-up') {
        void window.ump.setVolume((playback.volume || 100) + 5);
      } else if (evt.type === 'wheel-down') {
        void window.ump.setVolume((playback.volume || 100) - 5);
      } else if (evt.type === 'key' && evt.key) {
        const k = evt.key;
        if (k === 'SPACE' || k === 'k') void window.ump.togglePause();
        else if (k === 'f' || k === 'F11') void window.ump.toggleFullscreen();
        else if (k === 'ESC' && fullscreen) void window.ump.toggleFullscreen();
        else if (k === 'm') void window.ump.toggleMute();
        else if (k === 'LEFT') void window.ump.seekTo(-settings.seekStepSeconds, false);
        else if (k === 'RIGHT') void window.ump.seekTo(settings.seekStepSeconds, false);
        else if (k === 'Shift+LEFT') void window.ump.seekTo(-15, false);
        else if (k === 'Shift+RIGHT') void window.ump.seekTo(15, false);
        else if (k === 'UP') void window.ump.setVolume((playback.volume || 100) + 5);
        else if (k === 'DOWN') void window.ump.setVolume((playback.volume || 100) - 5);
        else if (k === '[') void window.ump.setSpeed(Math.max(0.25, playback.speed - 0.25));
        else if (k === ']') void window.ump.setSpeed(Math.min(3, playback.speed + 0.25));
        else if (k === 'BS') void window.ump.setSpeed(1);
        else if (k === ',') void window.ump.frameStep('backward');
        else if (k === '.') void window.ump.frameStep('forward');
        else if (k === 's') void window.ump.takeScreenshot();
        else if (k === 'd') setShowDiagOverlay((v) => !v);
      }
    });

    return () => {
      unsubState();
      unsubFs();
      unsubWin();
      unsubDiag();
      unsubExternal();
      unsubEnded();
      unsubSurface();
    };
  }, [openFiles, settings.autoplayNext, settings.seekStepSeconds, queue, queueIndex, playNextInQueue, playback.volume, playback.speed, fullscreen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFolderDialog();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenDialog('all');
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        if (activeMediaInfo) setInfoOpen((v) => !v);
        return;
      }
      if (e.key === 'F11') {
        e.preventDefault();
        void window.ump.toggleFullscreen();
        return;
      }
      if (e.key === 'Escape' && fullscreen) {
        e.preventDefault();
        void window.ump.toggleFullscreen();
        return;
      }

      if (inInput) return;

      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void window.ump.toggleFullscreen();
      } else if (nav === 'player-video' || nav === 'player-audio') {
        if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          void window.ump.togglePause();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          void window.ump.seekTo(e.shiftKey ? -15 : -settings.seekStepSeconds, false);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          void window.ump.seekTo(e.shiftKey ? 15 : settings.seekStepSeconds, false);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          void window.ump.setVolume(playback.volume + 5);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          void window.ump.setVolume(playback.volume - 5);
        } else if (e.key.toLowerCase() === 'm') {
          void window.ump.toggleMute();
        } else if (e.key === '[') {
          void window.ump.setSpeed(Math.max(0.25, playback.speed - 0.25));
        } else if (e.key === ']') {
          void window.ump.setSpeed(Math.min(3, playback.speed + 0.25));
        } else if (e.key === 'Backspace') {
          void window.ump.setSpeed(1);
        } else if (e.key === ',') {
          void window.ump.frameStep('backward');
        } else if (e.key === '.') {
          void window.ump.frameStep('forward');
        } else if (e.key.toLowerCase() === 's' && nav === 'player-video') {
          void window.ump.takeScreenshot();
        } else if (e.key.toLowerCase() === 'd' && nav === 'player-video') {
          setShowDiagOverlay((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nav, activeMediaInfo, fullscreen, handleOpenDialog, handleOpenFolderDialog, settings.seekStepSeconds, playback.volume, playback.speed]);

  // Drag & Drop across entire window
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    const paths = files.map((f) => window.ump.getPathForFile(f)).filter(Boolean);
    if (paths.length > 0) {
      void openFiles(paths);
    }
  };

  // Hide native mpv HWND whenever not actively displaying the Video Player screen
  useEffect(() => {
    if (nav !== 'player-video') {
      void window.ump.setVideoWindowVisible(false);
    }
  }, [nav]);

  // Filtered views
  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return library.filter((item) => {
      if (!q) return true;
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.extension.toLowerCase().includes(q) ||
        (item.codec || '').toLowerCase().includes(q) ||
        (item.hdrFormat || '').toLowerCase().includes(q) ||
        (item.deviceHint || '').toLowerCase().includes(q)
      );
    });
  }, [library, searchQuery]);

  const videos = useMemo(() => filteredLibrary.filter((i) => i.kind === 'video'), [filteredLibrary]);
  const images = useMemo(() => filteredLibrary.filter((i) => i.kind === 'image'), [filteredLibrary]);
  const audios = useMemo(() => filteredLibrary.filter((i) => i.kind === 'audio'), [filteredLibrary]);
  const filteredRecent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recent;
    return recent.filter((i) => i.fileName.toLowerCase().includes(q) || (i.codec || '').toLowerCase().includes(q));
  }, [recent, searchQuery]);

  const counts = useMemo(
    () => ({
      videos: library.filter((i) => i.kind === 'video').length,
      images: library.filter((i) => i.kind === 'image').length,
      audio: library.filter((i) => i.kind === 'audio').length,
      recent: recent.length,
      playlists: playlists.length,
    }),
    [library, recent, playlists]
  );

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const updated = await window.ump.updateSettings(partial);
    setSettings(updated);
  };

  const handleToggleTheme = () => {
    void handleUpdateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' });
  };

  const handleRemoveItem = async (filePath: string) => {
    await window.ump.removeFromLibrary(filePath);
    await refreshLibrary();
  };

  const handleAddToPlaylist = async (playlistId: number, filePath: string) => {
    await window.ump.addToPlaylist(playlistId, filePath);
    await refreshLibrary();
  };

  const handleImageDecoded = useCallback((payload: DecodedImagePayload) => {
    setImageExif(payload.exif);
    setImageDecoderLabel(payload.decoderUsed);
  }, []);

  const topTitle =
    nav === 'player-video'
      ? activeMediaInfo?.fileName || 'Video Player'
      : nav === 'player-image'
        ? activeMediaInfo?.fileName || 'Image Viewer'
        : nav === 'player-audio'
          ? activeMediaInfo?.fileName || 'Audio Player'
          : nav === 'videos'
            ? 'Videos'
            : nav === 'images'
              ? 'Images & RAW'
              : nav === 'audio'
                ? 'Audio'
                : nav === 'recent'
                  ? 'Recently Opened'
                  : nav === 'playlists'
                    ? 'Playlists'
                    : nav === 'folders'
                      ? 'Folders'
                      : nav === 'settings'
                        ? 'Settings'
                        : 'Kistora';

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TopBar
        title={topTitle}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        onOpenFiles={() => void handleOpenDialog('all')}
        onOpenFolder={() => void handleOpenFolderDialog()}
        theme={resolvedTheme}
        onToggleTheme={handleToggleTheme}
        infoOpen={infoOpen}
        onToggleInfo={() => setInfoOpen((v) => !v)}
        hasActiveMedia={Boolean(activeMediaInfo)}
        incognitoMode={settings.incognitoMode}
        onToggleIncognito={() => void handleUpdateSettings({ incognitoMode: !settings.incognitoMode })}
        maximized={maximized}
        fullscreen={fullscreen}
      />

      <div className="flex flex-1 overflow-hidden">
        {!fullscreen && (
          <Sidebar
            active={nav}
            onSelect={(section) => setNav(section)}
            hasActiveVideo={playback.mode === 'video' && playback.active}
            hasActiveImage={Boolean(activeImagePath)}
            hasActiveAudio={playback.mode === 'audio' && playback.active}
            counts={counts}
          />
        )}

        <main className="relative flex-1 overflow-hidden">
          {nav === 'home' && (
            <div key="home" className="animate-page-in h-full">
              <HomeView
              recent={filteredRecent.slice(0, 12)}
              playlists={playlists}
              counts={{ videos: counts.videos, images: counts.images, audio: counts.audio }}
              engineStatus={engineStatus}
              onOpenFiles={(kind) => void handleOpenDialog(kind)}
              onOpenFolder={() => void handleOpenFolderDialog()}
              onOpenItem={(item) => void openFile(item.filePath)}
              onRemoveItem={(p) => void handleRemoveItem(p)}
                onAddToPlaylist={(pid, fp) => void handleAddToPlaylist(pid, fp)}
              />
            </div>
          )}

          {nav === 'videos' && (
            <div key="videos" className="animate-page-in h-full overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight text-white">Videos</h1>
                <button
                  onClick={() => void handleOpenDialog('video')}
                  className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Open Video
                </button>
              </div>
              <MediaGrid
                items={videos}
                playlists={playlists}
                emptyTitle="No videos"
                emptySubtitle=""
                onOpenItem={(item) => void openFile(item.filePath)}
                onRemoveItem={(p) => void handleRemoveItem(p)}
                onAddToPlaylist={(pid, fp) => void handleAddToPlaylist(pid, fp)}
              />
            </div>
          )}

          {nav === 'images' && (
            <div key="images" className="animate-page-in h-full overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight text-white">Images</h1>
                <button
                  onClick={() => void handleOpenDialog('image')}
                  className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Open Image
                </button>
              </div>
              <MediaGrid
                items={images}
                playlists={playlists}
                emptyTitle="No images"
                emptySubtitle=""
                onOpenItem={(item) => void openFile(item.filePath)}
                onRemoveItem={(p) => void handleRemoveItem(p)}
                onAddToPlaylist={(pid, fp) => void handleAddToPlaylist(pid, fp)}
              />
            </div>
          )}

          {nav === 'audio' && (
            <div key="audio" className="animate-page-in h-full overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight text-white">Audio</h1>
                <button
                  onClick={() => void handleOpenDialog('audio')}
                  className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Open Audio
                </button>
              </div>
              <MediaGrid
                items={audios}
                playlists={playlists}
                emptyTitle="No audio"
                emptySubtitle=""
                onOpenItem={(item) => void openFile(item.filePath)}
                onRemoveItem={(p) => void handleRemoveItem(p)}
                onAddToPlaylist={(pid, fp) => void handleAddToPlaylist(pid, fp)}
              />
            </div>
          )}

          {nav === 'recent' && (
            <div key="recent" className="animate-page-in h-full overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight">Recently Opened</h1>
                {recent.length > 0 && (
                  <button
                    onClick={() => void window.ump.clearRecent().then(refreshLibrary)}
                    className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Clear History
                  </button>
                )}
              </div>
              <MediaGrid
                items={filteredRecent}
                playlists={playlists}
                onOpenItem={(item) => void openFile(item.filePath)}
                onRemoveItem={(p) => void handleRemoveItem(p)}
                onAddToPlaylist={(pid, fp) => void handleAddToPlaylist(pid, fp)}
              />
            </div>
          )}

          {nav === 'playlists' && (
            <div key="playlists" className="animate-page-in h-full">
              <PlaylistsView
                playlists={playlists}
                onRefresh={refreshLibrary}
                onPlayQueue={(paths, idx) => void openFile(paths[idx], { list: paths, index: idx })}
              />
            </div>
          )}

          {nav === 'folders' && (
            <div key="folders" className="animate-page-in h-full">
              <FoldersView
                onOpenFile={(p) => void openFile(p)}
                onLibraryChanged={refreshLibrary}
              />
            </div>
          )}

          {nav === 'settings' && (
            <div key="settings" className="animate-page-in h-full">
              <SettingsView
                settings={settings}
                onUpdate={handleUpdateSettings}
                diagnostics={diagnostics}
                onClearDiagnostics={async () => {
                  await window.ump.clearDiagnostics();
                  setDiagnostics([]);
                }}
              />
            </div>
          )}

          {nav === 'player-video' && (
            <VideoPlayerView
              mediaInfo={activeMediaInfo}
              state={playback}
              seekStepSeconds={settings.seekStepSeconds}
              subStyle={{
                fontSize: settings.subFontSize,
                color: settings.subColor,
                bgBox: settings.subBgBox,
              }}
              showDiagnostics={showDiagOverlay}
              onToggleDiagnostics={() => setShowDiagOverlay((v) => !v)}
              onToggleFullscreen={() => void window.ump.toggleFullscreen()}
              onOpenExternalSubtitle={() => void handleOpenExternalSubtitle()}
              onBackToLibrary={() => setNav('videos')}
              onPlayPrev={queue.length > 1 ? playPrevInQueue : undefined}
              onPlayNext={queue.length > 1 ? playNextInQueue : undefined}
            />
          )}

          {nav === 'player-image' && activeImagePath && (
            <ImageViewerView
              filePath={activeImagePath}
              siblings={imageSiblings}
              slideshowIntervalSeconds={settings.slideshowIntervalSeconds}
              rawAutoBright={settings.rawAutoBright}
              fullscreen={fullscreen}
              onSelectImage={(p) => void openFile(p)}
              onDecoded={handleImageDecoded}
              onToggleFullscreen={() => void window.ump.toggleFullscreen()}
              onBackToLibrary={() => setNav('images')}
            />
          )}

          {nav === 'player-audio' && (
            <AudioPlayerView
              mediaInfo={activeMediaInfo}
              state={playback}
              seekStepSeconds={settings.seekStepSeconds}
              onBackToLibrary={() => setNav('audio')}
              onPlayPrev={queue.length > 1 ? playPrevInQueue : undefined}
              onPlayNext={queue.length > 1 ? playNextInQueue : undefined}
            />
          )}
        </main>

        {/* Media info drawer sits in flex layout (NEVER overlaps native mpv HWND!) */}
        {infoOpen && activeMediaInfo && !fullscreen && (
          <MediaInfoDrawer
            info={activeMediaInfo}
            playbackState={playback}
            exifOverride={imageExif}
            decoderOverride={imageDecoderLabel}
            onClose={() => setInfoOpen(false)}
          />
        )}
      </div>

      {/* Full-window drag & drop overlay */}
      {dragActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div
            className="animate-overlay-pop flex flex-col items-center rounded-3xl border-2 border-dashed px-14 py-10 text-center"
            style={{ borderColor: 'var(--accent)', background: 'var(--bg-surface)' }}
          >
            <Upload className="mb-3 h-12 w-12" style={{ color: 'var(--accent)' }} />
            <div className="text-xl font-bold text-white">Drop to open</div>
          </div>
        </div>
      )}
    </div>
  );
}
