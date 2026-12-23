import { type ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { BrowserWindow, app, screen } from 'electron';
import type {
  AppSettings,
  AudioEqPreset,
  ChapterInfo,
  MpvTrack,
  PlaybackState,
  SubtitleStyleSettings,
  VideoEqSettings,
  ViewportRect,
} from '../../shared/types';
import { validateLocalPath } from '../security';
import { resolveEngines } from './engine-resolver';

type StateListener = (state: PlaybackState) => void;
type SurfaceEventListener = (evt: {
  type: 'click' | 'dblclick' | 'wheel-up' | 'wheel-down' | 'key';
  key?: string;
}) => void;
type LogListener = (level: 'info' | 'warn' | 'error', message: string) => void;
type EndedListener = (info: { filePath: string | null; reason: string }) => void;

const LUA_BRIDGE_SCRIPT = `
-- Kistora lightweight input bridge (no conversion, input forwarding only)
mp.add_forced_key_binding("MBTN_LEFT", "ump_click", function()
  mp.commandv("script-message", "ump-event", "click")
end)
mp.add_forced_key_binding("MBTN_LEFT_DBL", "ump_dblclick", function()
  mp.commandv("script-message", "ump-event", "dblclick")
end)
mp.add_forced_key_binding("WHEEL_UP", "ump_wheel_up", function()
  mp.commandv("script-message", "ump-event", "wheel-up")
end)
mp.add_forced_key_binding("WHEEL_DOWN", "ump_wheel_down", function()
  mp.commandv("script-message", "ump-event", "wheel-down")
end)
local keys = {"SPACE","k","f","F11","ESC","m","LEFT","RIGHT","UP","DOWN","Shift+LEFT","Shift+RIGHT","[","]","BS",",",".","s","d"}
for _, k in ipairs(keys) do
  mp.add_forced_key_binding(k, "ump_key_" .. k:gsub("[^%w]", "_"), function()
    mp.commandv("script-message", "ump-event", "key", k)
  end)
end
`;

function createEmptyState(): PlaybackState {
  return {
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
}

function audioFilterForPreset(preset: AudioEqPreset): string {
  switch (preset) {
    case 'bass':
      return 'equalizer=f=80:width_type=o:width=1.5:g=6,equalizer=f=180:width_type=o:width=1.5:g=3';
    case 'vocal':
      return 'highpass=f=120,equalizer=f=2200:width_type=o:width=2:g=4.5,dynaudnorm=f=150:g=11';
    case 'treble':
      return 'equalizer=f=6000:width_type=o:width=2:g=4,equalizer=f=12000:width_type=o:width=2:g=5';
    case 'night':
      return 'dynaudnorm=f=120:g=15:p=0.92:m=10';
    case 'off':
    default:
      return '';
  }
}

/**
 * Drives mpv as an isolated native frameless window (NO --wid foreign HWND embedding!).
 * On Windows 10/11 with Electron 36 + Intel/AMD/NVIDIA GPUs, embedding mpv via --wid into
 * a Chromium/BaseWindow HWND can leave a black D3D11 swapchain while audio plays normally.
 * Using mpv's own clean native Win32 borderless window (`--no-border --no-window-dragging
 * --auto-window-resize=no`) synced to Kistora's viewport rect in physical DPI pixels
 * guarantees real hardware-accelerated video & HDR output on every GPU and scaling factor.
 */
export class MpvController {
  private mainWin: BrowserWindow;
  private proc: ChildProcess | null = null;
  private socket: net.Socket | null = null;
  private pipePath = '';
  private luaScriptPath = '';
  private requestId = 1;
  private pending = new Map<number, { resolve: (val: unknown) => void; reject: (err: Error) => void }>();
  private rxBuffer = '';
  private state: PlaybackState = createEmptyState();
  private lastViewport: ViewportRect = { x: 240, y: 88, width: 960, height: 540, visible: false };
  private lastGeomString = '';
  private lastVisibleSent: boolean | null = null;
  private settings: AppSettings;
  private startPromise: Promise<boolean> | null = null;
  private emitTimer: NodeJS.Timeout | null = null;
  private geomDebounceTimer: NodeJS.Timeout | null = null;
  private voWatchdogTimer: NodeJS.Timeout | null = null;
  private retriedSoftwareDecode = false;
  private stateDirty = false;
  private ipcCounter = 0;
  private disposed = false;

  private onState: StateListener;
  private onSurfaceEvent: SurfaceEventListener;
  private onLog: LogListener;
  private onEnded: EndedListener;

  constructor(
    mainWin: BrowserWindow,
    settings: AppSettings,
    callbacks: {
      onState: StateListener;
      onSurfaceEvent: SurfaceEventListener;
      onLog: LogListener;
      onEnded: EndedListener;
    }
  ) {
    this.mainWin = mainWin;
    this.settings = settings;
    this.onState = callbacks.onState;
    this.onSurfaceEvent = callbacks.onSurfaceEvent;
    this.onLog = callbacks.onLog;
    this.onEnded = callbacks.onEnded;

    this.ensureLuaScript();
    this.bindMainWindowTracking();

    // Throttle high-frequency playback updates to ~15fps
    this.emitTimer = setInterval(() => {
      if (this.stateDirty) {
        this.stateDirty = false;
        this.onState({ ...this.state, tracks: [...this.state.tracks] });
      }
    }, 66);
  }

  public updateSettings(settings: AppSettings): void {
    this.settings = settings;
    if (this.isConnected()) {
      void this.setProperty('hwdec', settings.hwdec);
      if (settings.hdrMode === 'tone-map') {
        void this.setProperty('target-colorspace-hint', false);
        void this.setProperty('tone-mapping', 'bt.2446a');
      } else {
        void this.setProperty('target-colorspace-hint', true);
        void this.setProperty('tone-mapping', 'auto');
      }
    }
  }

  public getState(): PlaybackState {
    return { ...this.state, tracks: [...this.state.tracks] };
  }

  public setFullscreenState(fsActive: boolean): void {
    this.state.fullscreen = fsActive;
    this.scheduleViewportSync();
    this.markDirty();
  }

  private ensureLuaScript(): void {
    try {
      const dir = app.getPath('userData');
      fs.mkdirSync(dir, { recursive: true });
      this.luaScriptPath = path.join(dir, 'ump-mpv-bridge.lua');
      fs.writeFileSync(this.luaScriptPath, LUA_BRIDGE_SCRIPT, 'utf8');
    } catch (err) {
      this.onLog('warn', `Could not write mpv Lua bridge script: ${String(err)}`);
    }
  }

  private bindMainWindowTracking(): void {
    const sync = () => this.scheduleViewportSync();
    this.mainWin.on('move', sync);
    this.mainWin.on('resize', sync);
    this.mainWin.on('maximize', sync);
    this.mainWin.on('unmaximize', sync);
    this.mainWin.on('restore', () => {
      this.applyWindowVisibility(this.shouldShowVideoWindow());
      sync();
    });
    this.mainWin.on('enter-full-screen', sync);
    this.mainWin.on('leave-full-screen', sync);
    this.mainWin.on('minimize', () => {
      this.applyWindowVisibility(false);
    });
    this.mainWin.on('focus', () => {
      if (this.shouldShowVideoWindow() && this.isConnected()) {
        void this.setProperty('ontop', true);
      }
    });
    this.mainWin.on('blur', () => {
      // Allow Alt+Tab cleanly to other desktop windows without mpv staying stuck above them
      if (this.isConnected() && !this.state.fullscreen) {
        setTimeout(() => {
          if (!this.mainWin.isDestroyed() && !this.mainWin.isFocused()) {
            void this.setProperty('ontop', false);
          }
        }, 120);
      }
    });
  }

  private computePhysicalGeometry(): string {
    const cb = this.mainWin.getContentBounds();
    const disp = screen.getDisplayMatching(cb);
    const sf = disp.scaleFactor || 1;

    const fallbackW = Math.max(320, cb.width - 240);
    const fallbackH = Math.max(200, cb.height - 160);
    const vx = this.lastViewport.width >= 20 ? this.lastViewport.x : 240;
    const vy = this.lastViewport.height >= 20 ? this.lastViewport.y : 88;
    const vw = this.lastViewport.width >= 20 ? this.lastViewport.width : fallbackW;
    const vh = this.lastViewport.height >= 20 ? this.lastViewport.height : fallbackH;

    const physX = Math.max(0, Math.round((cb.x + vx) * sf));
    const physY = Math.max(0, Math.round((cb.y + vy) * sf));
    const physW = Math.max(100, Math.round(vw * sf));
    const physH = Math.max(100, Math.round(vh * sf));

    return `${physW}x${physH}+${physX}+${physY}`;
  }

  private shouldShowVideoWindow(): boolean {
    return (
      !this.mainWin.isDestroyed() &&
      !this.mainWin.isMinimized() &&
      this.lastViewport.visible &&
      this.state.mode === 'video' &&
      this.lastViewport.width >= 20 &&
      this.lastViewport.height >= 20
    );
  }

  public updateViewportRect(rect: ViewportRect): void {
    this.lastViewport = rect;
    this.scheduleViewportSync();
  }

  public setVideoWindowVisible(visible: boolean): void {
    this.lastViewport.visible = visible;
    this.applyWindowVisibility(this.shouldShowVideoWindow());
    if (visible) {
      this.scheduleViewportSync();
    }
  }

  private scheduleViewportSync(): void {
    if (this.geomDebounceTimer) clearTimeout(this.geomDebounceTimer);
    this.geomDebounceTimer = setTimeout(() => {
      this.geomDebounceTimer = null;
      this.applyViewportBounds();
    }, 16);
  }

  private applyWindowVisibility(show: boolean): void {
    if (!this.isConnected()) return;
    if (this.lastVisibleSent === show) return;
    this.lastVisibleSent = show;
    if (show) {
      void this.setProperty('window-minimized', false);
      void this.setProperty('ontop', true);
    } else {
      void this.setProperty('ontop', false);
      void this.setProperty('window-minimized', true);
    }
  }

  private applyViewportBounds(): void {
    if (!this.isConnected()) return;
    const show = this.shouldShowVideoWindow();
    this.applyWindowVisibility(show);
    if (!show) return;

    const geom = this.computePhysicalGeometry();
    if (geom !== this.lastGeomString) {
      this.lastGeomString = geom;
      void this.setProperty('geometry', geom);
    }
  }

  private isConnected(): boolean {
    return Boolean(this.proc && !this.proc.killed && this.socket && !this.socket.destroyed);
  }

  private async ensureStarted(mode: 'video' | 'audio'): Promise<boolean> {
    if (this.isConnected()) return true;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.spawnMpv(mode);
    try {
      return await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  private async spawnMpv(initialMode: 'video' | 'audio'): Promise<boolean> {
    const engines = await resolveEngines(this.settings);
    if (!engines.mpv.available || !engines.mpv.path) {
      this.state.lastError =
        'mpv playback engine not found. Install mpv or set its path in Settings.';
      this.onLog('error', this.state.lastError);
      this.markDirty();
      return false;
    }

    this.ipcCounter += 1;
    this.lastGeomString = '';
    this.lastVisibleSent = null;
    this.pipePath =
      process.platform === 'win32'
        ? `\\\\.\\pipe\\kistora-mpv-${process.pid}-${this.ipcCounter}`
        : `/tmp/kistora-mpv-${process.pid}-${this.ipcCounter}.sock`;

    const geom = this.computePhysicalGeometry();
    this.lastGeomString = geom;

    const args: string[] = [
      `--input-ipc-server=${this.pipePath}`,
      '--idle=yes',
      '--keep-open=yes',
      '--force-window=yes',
      '--osc=no',
      '--osd-level=0',
      '--no-border',
      '--no-window-dragging',
      '--auto-window-resize=no',
      '--title=Kistora',
      `--geometry=${geom}`,
      initialMode === 'video' ? '--ontop' : '--window-minimized=yes',
      '--no-config',
      '--input-default-bindings=no',
      '--input-vo-keyboard=no',
      '--cursor-autohide=1500',
      '--vo=gpu-next',
      `--gpu-api=${this.settings.gpuApi || 'd3d11'}`,
      `--hwdec=${this.settings.hwdec || 'auto-safe'}`,
      '--audio-pitch-correction=yes',
      '--video-sync=audio',
      '--cache=yes',
      '--demuxer-max-bytes=150MiB',
      '--demuxer-max-back-bytes=50MiB',
      '--demuxer-readahead-secs=20',
      '--sub-auto=fuzzy',
      '--sub-font-size=44',
      '--volume-max=150',
      `--volume=${this.settings.defaultVolume ?? 100}`,
      '--hr-seek=yes',
      '--msg-level=all=warn',
    ];

    if (this.settings.hdrMode === 'tone-map') {
      args.push('--target-colorspace-hint=no', '--tone-mapping=bt.2446a');
    } else {
      args.push('--target-colorspace-hint=yes', '--hdr-compute-peak=yes');
    }

    if (this.settings.defaultAudioLang) {
      args.push(`--alang=${this.settings.defaultAudioLang}`);
    }
    if (this.settings.defaultSubtitleLang) {
      args.push(`--slang=${this.settings.defaultSubtitleLang}`);
    }
    if (this.luaScriptPath && fs.existsSync(this.luaScriptPath)) {
      args.push(`--script=${this.luaScriptPath}`);
    }

    this.onLog('info', `Launching native mpv window (geom=${geom}, hwdec=${this.settings.hwdec}, mode=${initialMode})`);

    try {
      // IMPORTANT: windowsHide: false so Win32 never passes SW_HIDE to mpv's video window!
      this.proc = spawn(engines.mpv.path, args, {
        windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      this.state.lastError = `Failed to spawn mpv: ${String(err)}`;
      this.onLog('error', this.state.lastError);
      this.markDirty();
      return false;
    }

    this.proc.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) this.onLog('warn', `[mpv] ${text.slice(0, 300)}`);
    });

    this.proc.on('exit', (code) => {
      this.onLog('info', `mpv process exited (code=${code})`);
      this.socket?.destroy();
      this.socket = null;
      this.proc = null;
      this.lastVisibleSent = null;
      for (const [, waiter] of this.pending) {
        waiter.reject(new Error('mpv process exited'));
      }
      this.pending.clear();
      this.state.active = false;
      this.state.idle = true;
      this.state.paused = true;
      this.markDirty();
    });

    const connected = await this.connectPipeWithRetry(this.pipePath, 6000);
    if (!connected) {
      this.state.lastError = 'Timed out connecting to mpv IPC.';
      this.onLog('error', this.state.lastError);
      this.killProc();
      this.markDirty();
      return false;
    }

    await this.observeCoreProperties();
    return true;
  }

  private connectPipeWithRetry(pipePath: string, timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    return new Promise((resolve) => {
      const attempt = () => {
        if (this.disposed || !this.proc) return resolve(false);
        const sock = net.createConnection(pipePath);
        sock.once('connect', () => {
          this.socket = sock;
          this.attachSocketListeners(sock);
          resolve(true);
        });
        sock.once('error', () => {
          sock.destroy();
          if (Date.now() < deadline) {
            setTimeout(attempt, 80);
          } else {
            resolve(false);
          }
        });
      };
      attempt();
    });
  }

  private attachSocketListeners(sock: net.Socket): void {
    this.rxBuffer = '';
    sock.on('data', (chunk: Buffer) => {
      this.rxBuffer += chunk.toString('utf8');
      let nl = this.rxBuffer.indexOf('\n');
      while (nl >= 0) {
        const line = this.rxBuffer.slice(0, nl).trim();
        this.rxBuffer = this.rxBuffer.slice(nl + 1);
        if (line) this.handleIpcLine(line);
        nl = this.rxBuffer.indexOf('\n');
      }
    });
    sock.on('error', (err) => {
      this.onLog('warn', `mpv IPC socket error: ${err.message}`);
    });
    sock.on('close', () => {
      this.socket = null;
    });
  }

  private async observeCoreProperties(): Promise<void> {
    const props = [
      'pause',
      'idle-active',
      'time-pos',
      'duration',
      'volume',
      'mute',
      'speed',
      'hwdec-current',
      'video-codec',
      'audio-codec-name',
      'width',
      'height',
      'container-fps',
      'estimated-vf-fps',
      'video-params/pixelformat',
      'video-params/primaries',
      'video-params/gamma',
      'track-list',
      'paused-for-cache',
      'frame-drop-count',
      'vo-configured',
      'video-rotate',
      'sub-delay',
      'audio-delay',
      'ab-loop-a',
      'ab-loop-b',
      'eof-reached',
      'chapter-list',
      'chapter',
    ];
    for (let i = 0; i < props.length; i++) {
      void this.sendCommand(['observe_property', i + 1, props[i]]).catch(() => {});
    }
  }

  private handleIpcLine(line: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (typeof msg.request_id === 'number') {
      const waiter = this.pending.get(msg.request_id);
      if (waiter) {
        this.pending.delete(msg.request_id);
        if (msg.error && msg.error !== 'success') {
          waiter.reject(new Error(String(msg.error)));
        } else {
          waiter.resolve(msg.data);
        }
      }
      return;
    }

    const event = String(msg.event || '');
    if (event === 'property-change') {
      this.handlePropertyChange(String(msg.name || ''), msg.data);
    } else if (event === 'client-message') {
      const args = Array.isArray(msg.args) ? (msg.args as string[]) : [];
      if (args[0] === 'ump-event') {
        const type = args[1] as 'click' | 'dblclick' | 'wheel-up' | 'wheel-down' | 'key';
        this.onSurfaceEvent({ type, key: args[2] });
      }
    } else if (event === 'file-loaded') {
      this.state.lastError = null;
      this.state.active = true;
      this.state.idle = false;
      this.onLog('info', `Loaded directly in mpv: ${this.state.filePath}`);
      this.applyViewportBounds();
      this.markDirty();

      // Safety fallback: if video output hasn't configured after 2.5s under HW decode, retry in software mode
      if (this.voWatchdogTimer) clearTimeout(this.voWatchdogTimer);
      if (this.state.mode === 'video' && !this.retriedSoftwareDecode) {
        this.voWatchdogTimer = setTimeout(() => {
          if (this.state.active && this.state.mode === 'video' && !this.state.voConfigured && this.isConnected()) {
            this.retriedSoftwareDecode = true;
            this.onLog('warn', 'Video output failed under HW decode — switching to software decoding.');
            void this.setProperty('hwdec', 'no');
            void this.setProperty('vid', 'auto');
            if (this.state.filePath) {
              void this.sendCommand(['loadfile', this.state.filePath, 'replace', -1, 'vid=auto']).catch(() => {});
            }
          }
        }, 2500);
      }
    } else if (event === 'video-reconfig') {
      this.lastGeomString = '';
      this.applyViewportBounds();
      this.markDirty();
    } else if (event === 'end-file') {
      const reason = String(msg.reason || '');
      if (reason === 'error') {
        const fileErr = String(msg.file_error || 'Unsupported codec or unreadable file');
        this.state.lastError = `Playback failed: ${fileErr}.`;
        this.onLog('error', this.state.lastError);
      } else if (reason === 'eof') {
        this.onEnded({ filePath: this.state.filePath, reason });
      }
      this.markDirty();
    }
  }

  private handlePropertyChange(name: string, data: unknown): void {
    switch (name) {
      case 'pause':
        this.state.paused = Boolean(data);
        break;
      case 'idle-active':
        this.state.idle = Boolean(data);
        break;
      case 'time-pos':
        if (typeof data === 'number' && Number.isFinite(data)) this.state.position = data;
        break;
      case 'duration':
        if (typeof data === 'number' && Number.isFinite(data)) this.state.duration = data;
        break;
      case 'volume':
        if (typeof data === 'number' && Number.isFinite(data)) this.state.volume = Math.round(data);
        break;
      case 'mute':
        this.state.muted = Boolean(data);
        break;
      case 'speed':
        if (typeof data === 'number' && Number.isFinite(data)) this.state.speed = Number(data.toFixed(2));
        break;
      case 'hwdec-current':
        this.state.hwdecCurrent = data ? String(data) : null;
        break;
      case 'video-codec':
        this.state.videoCodec = data ? String(data) : null;
        break;
      case 'audio-codec-name':
        this.state.audioCodec = data ? String(data) : null;
        break;
      case 'width':
        this.state.videoWidth = typeof data === 'number' ? data : 0;
        break;
      case 'height':
        this.state.videoHeight = typeof data === 'number' ? data : 0;
        break;
      case 'container-fps':
      case 'estimated-vf-fps':
        if (typeof data === 'number' && data > 0) this.state.videoFps = Number(data.toFixed(3));
        break;
      case 'video-params/pixelformat':
        this.state.pixelFormat = data ? String(data) : null;
        break;
      case 'video-params/primaries':
        this.state.colorPrimaries = data ? String(data) : null;
        this.updateHdrActive();
        break;
      case 'video-params/gamma':
        this.state.colorGamma = data ? String(data) : null;
        this.updateHdrActive();
        break;
      case 'paused-for-cache':
        this.state.cacheBuffering = Boolean(data);
        break;
      case 'frame-drop-count':
        this.state.droppedFrames = typeof data === 'number' ? data : 0;
        break;
      case 'vo-configured':
        this.state.voConfigured = Boolean(data);
        break;
      case 'video-rotate':
        this.state.rotation = typeof data === 'number' ? data : 0;
        break;
      case 'sub-delay':
        this.state.subtitleDelay = typeof data === 'number' ? Number(data.toFixed(2)) : 0;
        break;
      case 'audio-delay':
        this.state.audioDelay = typeof data === 'number' ? Number(data.toFixed(2)) : 0;
        break;
      case 'ab-loop-a':
        this.state.abLoopA = typeof data === 'number' ? data : null;
        break;
      case 'ab-loop-b':
        this.state.abLoopB = typeof data === 'number' ? data : null;
        break;
      case 'chapter':
        this.state.currentChapter = typeof data === 'number' ? data : -1;
        break;
      case 'chapter-list':
        if (Array.isArray(data)) {
          this.state.chapters = (data as Array<Record<string, unknown>>).map((ch, idx) => ({
            index: idx,
            title: ch.title ? String(ch.title) : `Chapter ${idx + 1}`,
            time: typeof ch.time === 'number' ? ch.time : 0,
          }));
        } else {
          this.state.chapters = [];
        }
        break;
      case 'track-list':
        if (Array.isArray(data)) {
          this.state.tracks = (data as Array<Record<string, unknown>>).map((t) => ({
            id: Number(t.id),
            type: String(t.type) as MpvTrack['type'],
            title: t.title ? String(t.title) : undefined,
            lang: t.lang ? String(t.lang) : undefined,
            codec: t.codec ? String(t.codec) : undefined,
            selected: Boolean(t.selected),
            external: Boolean(t.external),
            default: Boolean(t.default),
            forced: Boolean(t.forced),
            channels: typeof t['demux-channel-count'] === 'number' ? t['demux-channel-count'] : undefined,
            sampleRate: typeof t['demux-samplerate'] === 'number' ? t['demux-samplerate'] : undefined,
            width: typeof t['demux-w'] === 'number' ? t['demux-w'] : undefined,
            height: typeof t['demux-h'] === 'number' ? t['demux-h'] : undefined,
            fps: typeof t['demux-fps'] === 'number' ? Number((t['demux-fps'] as number).toFixed(2)) : undefined,
          }));
        }
        break;
      default:
        return;
    }
    this.markDirty();
  }

  private updateHdrActive(): void {
    const gamma = (this.state.colorGamma || '').toLowerCase();
    const prim = (this.state.colorPrimaries || '').toLowerCase();
    this.state.hdrActive = gamma === 'pq' || gamma === 'hlg' || prim === 'bt.2020';
  }

  private markDirty(): void {
    this.stateDirty = true;
  }

  private sendCommand(command: unknown[]): Promise<unknown> {
    if (!this.socket || this.socket.destroyed) {
      return Promise.reject(new Error('mpv IPC is not connected'));
    }
    const id = this.requestId++;
    const payload = JSON.stringify({ command, request_id: id }) + '\n';
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket!.write(payload, (err) => {
        if (err) {
          this.pending.delete(id);
          reject(err);
        }
      });
    });
  }

  private async setProperty(name: string, value: unknown): Promise<void> {
    try {
      await this.sendCommand(['set_property', name, value]);
    } catch {
      // ignore non-critical property errors
    }
  }

  public async play(
    inputPath: string,
    options: { mode: 'video' | 'audio'; startPosition?: number }
  ): Promise<{ ok: boolean; error?: string }> {
    let filePath: string;
    try {
      filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }

    const ready = await this.ensureStarted(options.mode);
    if (!ready) {
      return { ok: false, error: this.state.lastError || 'Failed to start native mpv engine.' };
    }

    this.state.mode = options.mode;
    this.state.filePath = filePath;
    this.state.lastError = null;
    this.state.position = options.startPosition || 0;
    this.state.duration = 0;
    this.state.tracks = [];
    this.state.videoWidth = 0;
    this.state.videoHeight = 0;
    this.state.videoCodec = null;
    this.state.audioCodec = null;
    this.state.hwdecCurrent = null;
    this.state.abLoopA = null;
    this.state.abLoopB = null;
    this.state.chapters = [];
    this.state.currentChapter = -1;
    this.state.active = true;
    this.state.paused = false;
    this.retriedSoftwareDecode = false;
    this.lastGeomString = '';
    this.lastVisibleSent = null;

    if (this.voWatchdogTimer) {
      clearTimeout(this.voWatchdogTimer);
      this.voWatchdogTimer = null;
    }

    this.lastViewport.visible = options.mode === 'video';
    this.applyViewportBounds();

    const loadOpts: string[] = [options.mode === 'audio' ? 'vid=no' : 'vid=auto'];
    if (options.startPosition && options.startPosition > 2) {
      loadOpts.push(`start=${Math.floor(options.startPosition)}`);
    }

    try {
      await this.setProperty('vid', options.mode === 'audio' ? 'no' : 'auto');
      await this.setAudioEqPreset(this.settings.audioEqPreset || 'off');
      await this.setSubtitleStyle({
        fontSize: this.settings.subFontSize ?? 44,
        color: this.settings.subColor || '#FFFFFF',
        bgBox: Boolean(this.settings.subBgBox),
      });
      await this.sendCommand(['set_property', 'pause', false]);
      await this.sendCommand(['loadfile', filePath, 'replace', -1, loadOpts.join(',')]);
      if (options.mode === 'video') {
        this.applyWindowVisibility(true);
        const geom = this.computePhysicalGeometry();
        this.lastGeomString = geom;
        await this.setProperty('geometry', geom);
      } else {
        this.applyWindowVisibility(false);
      }
      this.markDirty();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.state.lastError = msg;
      this.markDirty();
      return { ok: false, error: msg };
    }
  }

  public async stop(): Promise<void> {
    if (this.isConnected()) {
      await this.sendCommand(['stop']).catch(() => {});
    }
    this.state.active = false;
    this.state.mode = 'none';
    this.state.filePath = null;
    this.state.paused = true;
    this.state.idle = true;
    this.state.position = 0;
    this.state.duration = 0;
    this.applyWindowVisibility(false);
    this.markDirty();
  }

  public async togglePause(): Promise<void> {
    if (this.isConnected()) await this.sendCommand(['cycle', 'pause']).catch(() => {});
  }

  public async setPaused(paused: boolean): Promise<void> {
    if (this.isConnected()) await this.setProperty('pause', paused);
  }

  public async seek(seconds: number, absolute = true): Promise<void> {
    if (!this.isConnected()) return;
    await this.sendCommand(['seek', seconds, absolute ? 'absolute' : 'relative']).catch(() => {});
  }

  public async frameStep(direction: 'forward' | 'backward'): Promise<void> {
    if (!this.isConnected()) return;
    await this.sendCommand([direction === 'forward' ? 'frame-step' : 'frame-back-step']).catch(() => {});
  }

  public async setVolume(volume: number): Promise<void> {
    const clamped = Math.max(0, Math.min(150, Math.round(volume)));
    if (this.isConnected()) await this.setProperty('volume', clamped);
  }

  public async toggleMute(): Promise<void> {
    if (this.isConnected()) await this.sendCommand(['cycle', 'mute']).catch(() => {});
  }

  public async setSpeed(speed: number): Promise<void> {
    const clamped = Math.max(0.1, Math.min(4.0, Number(speed.toFixed(2))));
    if (this.isConnected()) await this.setProperty('speed', clamped);
  }

  public async selectTrack(type: 'audio' | 'sub' | 'video', id: number | 'no'): Promise<void> {
    if (!this.isConnected()) return;
    const prop = type === 'audio' ? 'aid' : type === 'sub' ? 'sid' : 'vid';
    await this.setProperty(prop, id);
  }

  public async loadExternalSubtitle(inputPath: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
      if (!this.isConnected()) return { ok: false, error: 'No active playback session.' };
      await this.sendCommand(['sub-add', filePath, 'select']);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async setSubtitleDelay(seconds: number): Promise<void> {
    if (this.isConnected()) await this.setProperty('sub-delay', seconds);
  }

  public async setAudioDelay(seconds: number): Promise<void> {
    if (this.isConnected()) await this.setProperty('audio-delay', seconds);
  }

  public async setRotation(degrees: number): Promise<void> {
    const normalized = ((degrees % 360) + 360) % 360;
    if (this.isConnected()) await this.setProperty('video-rotate', normalized);
  }

  public async setAspectRatio(ratio: string): Promise<void> {
    this.state.aspectOverride = ratio;
    const val = ratio === 'auto' ? -1 : ratio;
    if (this.isConnected()) await this.setProperty('video-aspect-override', val);
    this.markDirty();
  }

  public async setAbLoop(point: 'a' | 'b' | 'clear'): Promise<void> {
    if (!this.isConnected()) return;
    if (point === 'clear') {
      await this.setProperty('ab-loop-a', 'no');
      await this.setProperty('ab-loop-b', 'no');
    } else if (point === 'a') {
      await this.setProperty('ab-loop-a', this.state.position);
    } else {
      await this.setProperty('ab-loop-b', this.state.position);
    }
  }

  public async setVideoEq(eq: Partial<VideoEqSettings>): Promise<void> {
    this.state.videoEq = {
      brightness: eq.brightness ?? this.state.videoEq.brightness,
      contrast: eq.contrast ?? this.state.videoEq.contrast,
      saturation: eq.saturation ?? this.state.videoEq.saturation,
      gamma: eq.gamma ?? this.state.videoEq.gamma,
    };
    if (this.isConnected()) {
      await this.setProperty('brightness', Math.max(-50, Math.min(50, this.state.videoEq.brightness)));
      await this.setProperty('contrast', Math.max(-50, Math.min(50, this.state.videoEq.contrast)));
      await this.setProperty('saturation', Math.max(-50, Math.min(50, this.state.videoEq.saturation)));
      await this.setProperty('gamma', Math.max(-50, Math.min(50, this.state.videoEq.gamma)));
    }
    this.markDirty();
  }

  public async setAudioEqPreset(preset: AudioEqPreset): Promise<void> {
    this.state.audioEqPreset = preset;
    if (this.isConnected()) {
      await this.setProperty('af', audioFilterForPreset(preset));
    }
    this.markDirty();
  }

  public async setSubtitleStyle(style: Partial<SubtitleStyleSettings>): Promise<void> {
    if (!this.isConnected()) return;
    if (typeof style.fontSize === 'number') {
      await this.setProperty('sub-font-size', Math.max(24, Math.min(72, Math.round(style.fontSize))));
    }
    if (typeof style.color === 'string' && style.color) {
      await this.setProperty('sub-color', style.color);
    }
    if (typeof style.bgBox === 'boolean') {
      await this.setProperty('sub-back-color', style.bgBox ? '0.0/0.0/0.0/0.72' : '0.0/0.0/0.0/0.0');
      await this.setProperty('sub-border-style', style.bgBox ? 'background-box' : 'outline-and-shadow');
    }
  }

  public async jumpChapter(index: number): Promise<void> {
    if (!this.isConnected()) return;
    if (this.state.chapters.length === 0) return;
    const clamped = Math.max(0, Math.min(this.state.chapters.length - 1, Math.round(index)));
    await this.setProperty('chapter', clamped);
  }

  public async takeScreenshot(): Promise<{ ok: boolean; path?: string; error?: string }> {
    if (!this.isConnected() || this.state.mode !== 'video') {
      return { ok: false, error: 'No active video playback to snapshot.' };
    }
    try {
      const picturesDir = path.join(app.getPath('pictures'), 'Kistora');
      fs.mkdirSync(picturesDir, { recursive: true });
      const base = this.state.filePath ? path.basename(this.state.filePath, path.extname(this.state.filePath)) : 'frame';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const outPath = path.join(picturesDir, `${base}_${ts}.png`);
      await this.sendCommand(['screenshot-to-file', outPath, 'video']);
      return { ok: true, path: outPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private killProc(): void {
    try {
      this.socket?.destroy();
    } catch {
      // ignore
    }
    this.socket = null;
    try {
      if (this.proc && !this.proc.killed) {
        this.proc.kill();
      }
    } catch {
      // ignore
    }
    this.proc = null;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.voWatchdogTimer) {
      clearTimeout(this.voWatchdogTimer);
      this.voWatchdogTimer = null;
    }
    if (this.geomDebounceTimer) {
      clearTimeout(this.geomDebounceTimer);
      this.geomDebounceTimer = null;
    }
    if (this.emitTimer) {
      clearInterval(this.emitTimer);
      this.emitTimer = null;
    }
    if (this.socket && !this.socket.destroyed) {
      try {
        this.socket.write(JSON.stringify({ command: ['quit'] }) + '\n');
      } catch {
        // ignore
      }
    }
    this.killProc();
  }
}
