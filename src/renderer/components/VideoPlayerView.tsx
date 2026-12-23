import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Gauge,
  Languages,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Volume2,
  VolumeX,
  Plus,
} from 'lucide-react';
import type { AudioEqPreset, MediaInfo, PlaybackState, SubtitleStyleSettings } from '../../shared/types';
import { fileBaseName, formatResolutionLabel, formatTime } from '../utils/format';

interface VideoPlayerViewProps {
  mediaInfo: MediaInfo | null;
  state: PlaybackState;
  seekStepSeconds: number;
  subStyle: SubtitleStyleSettings;
  showDiagnostics: boolean;
  onToggleDiagnostics: () => void;
  onToggleFullscreen: () => void;
  onOpenExternalSubtitle: () => void;
  onBackToLibrary: () => void;
  onPlayPrev?: () => void;
  onPlayNext?: () => void;
}

type TrayTab = 'none' | 'audio' | 'sub' | 'speed' | 'view' | 'eq' | 'chapters';

const AUDIO_EQ_PRESETS: Array<{ id: AudioEqPreset; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'bass', label: 'Bass' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'treble', label: 'Treble' },
  { id: 'night', label: 'Night' },
];

const SUB_COLORS = ['#FFFFFF', '#FFE066', '#67E8F9'];

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const ASPECTS = ['auto', '16:9', '16:10', '4:3', '21:9', '1:1'];

export const VideoPlayerView: React.FC<VideoPlayerViewProps> = ({
  mediaInfo,
  state,
  seekStepSeconds,
  subStyle,
  showDiagnostics,
  onToggleDiagnostics,
  onToggleFullscreen,
  onOpenExternalSubtitle,
  onBackToLibrary,
  onPlayPrev,
  onPlayNext,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tray, setTray] = useState<TrayTab>('none');
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [snapshotToast, setSnapshotToast] = useState<string | null>(null);

  const pushViewport = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    void window.ump.updateViewportRect({
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      visible: rect.width >= 20 && rect.height >= 20,
    });
  }, []);

  useEffect(() => {
    pushViewport();
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => pushViewport());
    ro.observe(el);
    window.addEventListener('resize', pushViewport);
    const raf = requestAnimationFrame(pushViewport);
    const t1 = setTimeout(pushViewport, 60);
    const t2 = setTimeout(pushViewport, 250);
    const t3 = setTimeout(pushViewport, 700);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      ro.disconnect();
      window.removeEventListener('resize', pushViewport);
      void window.ump.setVideoWindowVisible(false);
    };
  }, [pushViewport, tray, showDiagnostics, state.fullscreen, state.filePath]);

  const audioTracks = state.tracks.filter((t) => t.type === 'audio');
  const subTracks = state.tracks.filter((t) => t.type === 'sub');
  const currentTime = scrubValue ?? state.position;
  const duration = state.duration || mediaInfo?.duration || 0;
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const title = mediaInfo?.fileName || (state.filePath ? fileBaseName(state.filePath) : 'Video Player');
  const hdrLabel =
    mediaInfo?.primaryVideo?.hdrFormat || (state.hdrActive ? 'HDR' : null);
  const resLabel = formatResolutionLabel(
    state.videoWidth || mediaInfo?.primaryVideo?.width,
    state.videoHeight || mediaInfo?.primaryVideo?.height
  );

  const handleSnapshot = async () => {
    const res = await window.ump.takeScreenshot();
    if (res.ok && res.path) {
      setSnapshotToast(`Saved snapshot: ${fileBaseName(res.path)}`);
      setTimeout(() => setSnapshotToast(null), 3200);
    } else if (res.error) {
      setSnapshotToast(`Snapshot failed: ${res.error}`);
      setTimeout(() => setSnapshotToast(null), 3200);
    }
  };

  const toggleTray = (tab: TrayTab) => {
    setTray((prev) => (prev === tab ? 'none' : tab));
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ background: '#000000' }}>
      {/* Slim header strip above native video surface */}
      {!state.fullscreen && (
        <div
          className="flex h-10 shrink-0 items-center justify-between border-b px-3"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={onBackToLibrary}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors"
              style={{ color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Library
            </button>
            <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {title}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {resLabel && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                {resLabel}
              </span>
            )}
            {state.videoFps > 0 && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 tabular-nums">
                {state.videoFps.toFixed(0)} FPS
              </span>
            )}
            {hdrLabel && (
              <span className="flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                <Sparkles className="h-2.5 w-2.5" />
                {hdrLabel}
              </span>
            )}
            <span
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                background: state.hwdecCurrent ? 'rgba(16,185,129,0.18)' : 'rgba(148,163,184,0.16)',
                color: state.hwdecCurrent ? '#34d399' : '#cbd5e1',
              }}
              title="Active video decoding engine"
            >
              <Cpu className="h-2.5 w-2.5" />
              {state.hwdecCurrent ? `HW: ${state.hwdecCurrent}` : 'SW Decode'}
            </span>
          </div>
        </div>
      )}

      {/* Native mpv video surface viewport — kept strictly unobstructed for HDR/D3D11 zero-copy rendering */}
      <div
        ref={stageRef}
        className="relative flex-1 bg-black"
        style={{ minHeight: 160 }}
      >
        {/* Shown only when mpv has not yet configured video output or hit an error */}
        {!state.active && !state.lastError && (
          <div className="flex h-full w-full items-center justify-center text-sm text-white">
            Select a video
          </div>
        )}
      </div>

      {/* Diagnostic / Error bar (outside video HWND so never clipped!) */}
      {(state.lastError || snapshotToast || showDiagnostics) && (
        <div
          className="shrink-0 border-t px-4 py-2 text-[11.5px]"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {state.lastError && (
            <div className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{state.lastError}</span>
            </div>
          )}
          {snapshotToast && !state.lastError && (
            <div className="flex items-center gap-2 text-emerald-400">
              <Camera className="h-3.5 w-3.5 shrink-0" />
              <span>{snapshotToast}</span>
            </div>
          )}
          {showDiagnostics && !state.lastError && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
              <span>Codec: <b className="text-sky-400">{state.videoCodec || '—'}</b></span>
              <span>Audio: <b className="text-sky-400">{state.audioCodec || '—'}</b></span>
              <span>Res: <b>{state.videoWidth}×{state.videoHeight}</b></span>
              <span>FPS: <b>{state.videoFps || '—'}</b></span>
              <span>PixFmt: <b>{state.pixelFormat || '—'}</b></span>
              <span>HW: <b className="text-emerald-400">{state.hwdecCurrent || 'software'}</b></span>
              <span>Color: <b>{state.colorPrimaries || '—'} / {state.colorGamma || '—'}</b></span>
              <span>Drops: <b className={state.droppedFrames > 0 ? 'text-red-400' : 'text-white'}>{state.droppedFrames}</b></span>
              <span>Speed: <b>{state.speed}x</b></span>
              <span>Buffer: <b>{state.cacheBuffering ? 'buffering' : 'ok'}</b></span>
            </div>
          )}
        </div>
      )}

      {/* Expandable docked control tray (pushes native video HWND up cleanly — zero overlap clipping!) */}
      {tray !== 'none' && (
        <div
          className="animate-tray-in flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-2.5 text-[12px]"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          {tray === 'audio' && (
            <>
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Audio Track
              </span>
              {audioTracks.length === 0 && (
                <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>No audio tracks detected</span>
              )}
              {audioTracks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => window.ump.selectTrack('audio', t.id)}
                  className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors"
                  style={{
                    background: t.selected ? 'var(--accent)' : 'var(--bg-hover)',
                    color: t.selected ? '#fff' : 'var(--text-primary)',
                  }}
                >
                  #{t.id} {t.lang?.toUpperCase() || 'UND'} {t.title ? `· ${t.title}` : ''} {t.codec ? `(${t.codec.toUpperCase()})` : ''}
                </button>
              ))}
              <div className="flex items-center gap-1.5 border-l pl-2" style={{ borderColor: 'var(--border-strong)' }}>
                <span className="text-[10.5px] font-semibold uppercase text-white/75">EQ</span>
                {AUDIO_EQ_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => void window.ump.setAudioEqPreset(p.id)}
                    className="rounded-md px-2 py-1 text-[11px] font-medium"
                    style={{
                      background: state.audioEqPreset === p.id ? 'var(--accent)' : 'var(--bg-hover)',
                      color: '#fff',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>Delay: {state.audioDelay.toFixed(1)}s</span>
                <button onClick={() => window.ump.setAudioDelay(state.audioDelay - 0.1)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>−0.1</button>
                <button onClick={() => window.ump.setAudioDelay(0)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>Reset</button>
                <button onClick={() => window.ump.setAudioDelay(state.audioDelay + 0.1)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>+0.1</button>
              </div>
            </>
          )}

          {tray === 'sub' && (
            <>
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Subtitles
              </span>
              <button
                onClick={() => window.ump.selectTrack('sub', 'no')}
                className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
                style={{
                  background: !subTracks.some((t) => t.selected) ? 'var(--accent)' : 'var(--bg-hover)',
                  color: !subTracks.some((t) => t.selected) ? '#fff' : 'var(--text-primary)',
                }}
              >
                Off
              </button>
              {subTracks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => window.ump.selectTrack('sub', t.id)}
                  className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
                  style={{
                    background: t.selected ? 'var(--accent)' : 'var(--bg-hover)',
                    color: t.selected ? '#fff' : 'var(--text-primary)',
                  }}
                >
                  #{t.id} {t.lang?.toUpperCase() || 'UND'} {t.title ? `· ${t.title}` : ''} {t.external ? '(EXT)' : ''}
                </button>
              ))}
              <button
                onClick={onOpenExternalSubtitle}
                className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
              >
                <Plus className="h-3 w-3" />
                Load Subtitle...
              </button>
              <div className="flex items-center gap-2 border-l pl-2" style={{ borderColor: 'var(--border-strong)' }}>
                <span className="text-[10.5px] text-white/75">Size</span>
                <input
                  type="range"
                  min={24}
                  max={72}
                  value={subStyle.fontSize}
                  onChange={(e) => void window.ump.setSubtitleStyle({ fontSize: Number(e.target.value) })}
                  className="ump-slider w-16"
                />
                <div className="flex items-center gap-1">
                  {SUB_COLORS.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => void window.ump.setSubtitleStyle({ color: hex })}
                      className="h-4 w-4 rounded-full border"
                      style={{
                        background: hex,
                        borderColor: subStyle.color === hex ? '#7c3aed' : 'rgba(255,255,255,0.35)',
                      }}
                      title={`Subtitle color ${hex}`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => void window.ump.setSubtitleStyle({ bgBox: !subStyle.bgBox })}
                  className="rounded-md px-2 py-0.5 text-[10.5px] font-medium"
                  style={{
                    background: subStyle.bgBox ? 'var(--accent)' : 'var(--bg-hover)',
                    color: '#fff',
                  }}
                >
                  Box
                </button>
              </div>
              <div className="ml-auto flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>Delay: {state.subtitleDelay.toFixed(1)}s</span>
                <button onClick={() => window.ump.setSubtitleDelay(state.subtitleDelay - 0.5)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>−0.5</button>
                <button onClick={() => window.ump.setSubtitleDelay(0)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>Reset</button>
                <button onClick={() => window.ump.setSubtitleDelay(state.subtitleDelay + 0.5)} className="rounded px-1.5 py-0.5" style={{ background: 'var(--bg-hover)' }}>+0.5</button>
              </div>
            </>
          )}

          {tray === 'speed' && (
            <>
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Playback Speed
              </span>
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  onClick={() => window.ump.setSpeed(sp)}
                  className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium tabular-nums"
                  style={{
                    background: Math.abs(state.speed - sp) < 0.01 ? 'var(--accent)' : 'var(--bg-hover)',
                    color: Math.abs(state.speed - sp) < 0.01 ? '#fff' : 'var(--text-primary)',
                  }}
                >
                  {sp}x
                </button>
              ))}
            </>
          )}

          {tray === 'eq' && (
            <div className="flex w-full flex-wrap items-center gap-4">
              {(['brightness', 'contrast', 'saturation', 'gamma'] as const).map((key) => (
                <label key={key} className="flex items-center gap-2 text-[11px] capitalize text-white">
                  <span className="w-16">{key}</span>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={state.videoEq[key]}
                    onChange={(e) => void window.ump.setVideoEq({ [key]: Number(e.target.value) })}
                    className="ump-slider w-24"
                  />
                  <span className="w-7 text-right font-mono tabular-nums text-white/80">
                    {state.videoEq[key]}
                  </span>
                </label>
              ))}
              <button
                onClick={() => void window.ump.setVideoEq({ brightness: 0, contrast: 0, saturation: 0, gamma: 0 })}
                className="btn-secondary ml-auto rounded-lg px-2.5 py-1 text-[11px] font-medium"
              >
                Reset
              </button>
            </div>
          )}

          {tray === 'chapters' && (
            <div className="flex w-full flex-wrap items-center gap-2">
              {state.chapters.length === 0 ? (
                <span className="text-[11.5px] text-white/70">No chapters</span>
              ) : (
                state.chapters.map((ch) => (
                  <button
                    key={ch.index}
                    onClick={() => void window.ump.jumpChapter(ch.index)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium"
                    style={{
                      background: state.currentChapter === ch.index ? 'var(--accent)' : 'var(--bg-hover)',
                      color: '#fff',
                    }}
                  >
                    {ch.title} · {formatTime(ch.time)}
                  </button>
                ))
              )}
            </div>
          )}

          {tray === 'view' && (
            <>
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Aspect
              </span>
              {ASPECTS.map((ratio) => (
                <button
                  key={ratio}
                  onClick={() => window.ump.setAspectRatio(ratio)}
                  className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
                  style={{
                    background: state.aspectOverride === ratio ? 'var(--accent)' : 'var(--bg-hover)',
                    color: state.aspectOverride === ratio ? '#fff' : 'var(--text-primary)',
                  }}
                >
                  {ratio}
                </button>
              ))}
              <button
                onClick={() => window.ump.setRotation(state.rotation + 90)}
                className="ml-2 flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}
              >
                <RotateCw className="h-3 w-3" /> Rotate ({state.rotation}°)
              </button>
              <div className="ml-auto flex items-center gap-1.5">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>A-B Loop:</span>
                <button
                  onClick={() => window.ump.setAbLoop('a')}
                  className="rounded px-2 py-0.5 text-[11px] font-medium"
                  style={{ background: state.abLoopA != null ? 'var(--accent-soft)' : 'var(--bg-hover)', color: state.abLoopA != null ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  A {state.abLoopA != null ? formatTime(state.abLoopA) : ''}
                </button>
                <button
                  onClick={() => window.ump.setAbLoop('b')}
                  className="rounded px-2 py-0.5 text-[11px] font-medium"
                  style={{ background: state.abLoopB != null ? 'var(--accent-soft)' : 'var(--bg-hover)', color: state.abLoopB != null ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  B {state.abLoopB != null ? formatTime(state.abLoopB) : ''}
                </button>
                {(state.abLoopA != null || state.abLoopB != null) && (
                  <button
                    onClick={() => window.ump.setAbLoop('clear')}
                    className="rounded px-2 py-0.5 text-[11px] font-medium text-red-400"
                    style={{ background: 'var(--bg-hover)' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main docked playback controls bar */}
      <div
        className="shrink-0 border-t px-4 pt-2.5 pb-3"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Timeline seek bar */}
        <div className="mb-2.5 flex items-center gap-3">
          <span className="w-14 text-right font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatTime(currentTime)}
          </span>
          <div className="relative flex flex-1 items-center">
            <div className="relative h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--border-strong)' }}>
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #7c3aed, #38bdf8)' }}
              />
              {duration > 0 &&
                state.chapters.map((ch) => {
                  const pct = Math.max(0, Math.min(100, (ch.time / duration) * 100));
                  return (
                    <span
                      key={ch.index}
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white/80"
                      style={{ left: `${pct}%` }}
                      title={`${ch.title} (${formatTime(ch.time)})`}
                    />
                  );
                })}
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={Math.min(duration || 100, currentTime)}
              onChange={(e) => setScrubValue(Number(e.target.value))}
              onMouseUp={(e) => {
                const v = Number((e.target as HTMLInputElement).value);
                setScrubValue(null);
                void window.ump.seekTo(v, true);
              }}
              onTouchEnd={() => {
                if (scrubValue != null) {
                  void window.ump.seekTo(scrubValue, true);
                  setScrubValue(null);
                }
              }}
              onKeyUp={(e) => {
                const v = Number((e.target as HTMLInputElement).value);
                setScrubValue(null);
                void window.ump.seekTo(v, true);
              }}
              className="absolute inset-0 h-5 w-full cursor-pointer opacity-0"
              aria-label="Seek timeline"
            />
          </div>
          <span className="w-14 font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {formatTime(duration)}
          </span>
        </div>

        {/* Transport buttons row */}
        <div className="flex items-center justify-between gap-2">
          {/* Left: Transport */}
          <div className="flex items-center gap-1">
            {onPlayPrev && (
              <button onClick={onPlayPrev} className="rounded-lg p-2 transition-colors hover:bg-white/10" title="Previous file">
                <SkipBack className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => window.ump.seekTo(-seekStepSeconds, false)}
              className="rounded-lg px-2 py-1.5 text-[11px] font-medium tabular-nums transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title={`Seek backward ${seekStepSeconds}s`}
            >
              −{seekStepSeconds}s
            </button>
            <button
              onClick={() => window.ump.frameStep('backward')}
              className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title="Previous frame (,)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => window.ump.togglePause()}
              className="btn-primary mx-1 flex h-10 w-10 items-center justify-center rounded-full"
              title="Play / Pause (Space)"
            >
              {state.paused ? <Play className="ml-0.5 h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
            </button>
            <button
              onClick={() => window.ump.frameStep('forward')}
              className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title="Next frame (.)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => window.ump.seekTo(seekStepSeconds, false)}
              className="rounded-lg px-2 py-1.5 text-[11px] font-medium tabular-nums transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title={`Seek forward ${seekStepSeconds}s`}
            >
              +{seekStepSeconds}s
            </button>
            {onPlayNext && (
              <button onClick={onPlayNext} className="rounded-lg p-2 transition-colors hover:bg-white/10" title="Next file">
                <SkipForward className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Center: Volume */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.ump.toggleMute()}
              className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title="Mute / Unmute (M)"
            >
              {state.muted || state.volume === 0 ? (
                <VolumeX className="h-4 w-4 text-red-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={150}
              value={state.muted ? 0 : state.volume}
              onChange={(e) => window.ump.setVolume(Number(e.target.value))}
              className="ump-slider w-24"
              aria-label="Volume"
            />
            <span className="w-9 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {state.muted ? '0%' : `${state.volume}%`}
            </span>
          </div>

          {/* Right: Tracks, Speed, View, Snapshot, Diagnostics, Fullscreen */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => toggleTray('audio')}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors"
              style={{
                background: tray === 'audio' ? 'var(--bg-active)' : 'transparent',
                color: tray === 'audio' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Audio tracks & delay"
            >
              <Languages className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Audio</span>
            </button>
            <button
              onClick={() => toggleTray('sub')}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors"
              style={{
                background: tray === 'sub' ? 'var(--bg-active)' : 'transparent',
                color: tray === 'sub' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Subtitles (SRT, ASS, SSA, SUB, VTT)"
            >
              <Subtitles className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Subs</span>
            </button>
            <button
              onClick={() => toggleTray('speed')}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium tabular-nums transition-colors"
              style={{
                background: tray === 'speed' ? 'var(--bg-active)' : 'transparent',
                color: tray === 'speed' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Playback speed"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>{state.speed}x</span>
            </button>
            <button
              onClick={() => toggleTray('eq')}
              className="rounded-lg p-1.5 transition-colors"
              style={{
                background: tray === 'eq' ? 'var(--bg-active)' : 'transparent',
                color: tray === 'eq' ? '#ffffff' : 'var(--text-secondary)',
              }}
              title="Video Equalizer (Brightness, Contrast, Saturation, Gamma)"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            {state.chapters.length > 0 && (
              <button
                onClick={() => toggleTray('chapters')}
                className="rounded-lg p-1.5 transition-colors"
                style={{
                  background: tray === 'chapters' ? 'var(--bg-active)' : 'transparent',
                  color: tray === 'chapters' ? '#ffffff' : 'var(--text-secondary)',
                }}
                title="Chapters"
              >
                <Bookmark className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={() => toggleTray('view')}
              className="rounded-lg p-1.5 transition-colors"
              style={{
                background: tray === 'view' ? 'var(--bg-active)' : 'transparent',
                color: tray === 'view' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Aspect ratio, rotation, A-B loop"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleSnapshot}
              className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title="Save frame snapshot (S)"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onToggleDiagnostics}
              className="rounded-lg p-1.5 transition-colors"
              style={{
                background: showDiagnostics ? 'var(--bg-active)' : 'transparent',
                color: showDiagnostics ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="Toggle live playback diagnostics (D)"
            >
              <Activity className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onToggleFullscreen}
              className="rounded-lg p-1.5 transition-colors hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
              title="Fullscreen (F / F11)"
            >
              {state.fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
