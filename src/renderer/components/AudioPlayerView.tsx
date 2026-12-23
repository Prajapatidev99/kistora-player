import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  Disc3,
  Gauge,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioEqPreset, MediaInfo, PlaybackState } from '../../shared/types';
import { fileBaseName, formatBitrate, formatTime } from '../utils/format';

interface AudioPlayerViewProps {
  mediaInfo: MediaInfo | null;
  state: PlaybackState;
  seekStepSeconds: number;
  onBackToLibrary: () => void;
  onPlayPrev?: () => void;
  onPlayNext?: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const AUDIO_EQ: Array<{ id: AudioEqPreset; label: string }> = [
  { id: 'off', label: 'Flat' },
  { id: 'bass', label: 'Bass' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'treble', label: 'Treble' },
  { id: 'night', label: 'Night' },
];

export const AudioPlayerView: React.FC<AudioPlayerViewProps> = ({
  mediaInfo,
  state,
  seekStepSeconds,
  onBackToLibrary,
  onPlayPrev,
  onPlayNext,
}) => {
  const [artwork, setArtwork] = useState<string | null>(null);
  const [scrubValue, setScrubValue] = useState<number | null>(null);

  const filePath = mediaInfo?.filePath || state.filePath;
  useEffect(() => {
    let cancelled = false;
    setArtwork(null);
    if (!filePath) return;
    window.ump
      .getAudioArtwork(filePath)
      .then((art) => {
        if (!cancelled) setArtwork(art);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [filePath]);

  const currentTime = scrubValue ?? state.position;
  const duration = state.duration || mediaInfo?.duration || 0;
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const tags = mediaInfo?.tags || {};
  const title = tags.title || tags.TITLE || (filePath ? fileBaseName(filePath) : 'Audio Track');
  const artist = tags.artist || tags.ARTIST || tags.album_artist || 'Unknown Artist';
  const album = tags.album || tags.ALBUM || '';
  const pa = mediaInfo?.primaryAudio;
  const audioTracks = state.tracks.filter((t) => t.type === 'audio');

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ background: 'var(--bg-app)' }}>
      {/* Header */}
      <div
        className="flex h-10 shrink-0 items-center justify-between border-b px-3"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <button
          onClick={onBackToLibrary}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium"
          style={{ color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Library
        </button>
        <div className="flex items-center gap-1.5">
          {pa && (
            <span className="rounded bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-300">
              {pa.codecName}
            </span>
          )}
          {pa?.sampleRate && (
            <span className="rounded px-2 py-0.5 text-[10px] tabular-nums" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
              {(pa.sampleRate / 1000).toFixed(1)} kHz
            </span>
          )}
          {pa?.bitDepth && (
            <span className="rounded px-2 py-0.5 text-[10px]" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
              {pa.bitDepth}-bit
            </span>
          )}
          {pa?.bitrate && (
            <span className="rounded px-2 py-0.5 text-[10px] tabular-nums" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
              {formatBitrate(pa.bitrate)}
            </span>
          )}
        </div>
      </div>

      {/* Main artwork & info */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-8">
        <div
          className="relative flex h-64 w-64 items-center justify-center overflow-hidden rounded-3xl border shadow-2xl"
          style={{
            background: 'linear-gradient(135deg, rgba(99,102,241,0.22), rgba(56,189,248,0.14))',
            borderColor: 'var(--border-strong)',
          }}
        >
          {artwork ? (
            <img src={artwork} alt={title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-3">
              {state.active && !state.paused ? (
                <Disc3 className="h-24 w-24 animate-spin text-sky-400" style={{ animationDuration: '5s' }} />
              ) : (
                <Music className="h-20 w-20 text-sky-400/70" />
              )}
              <span className="text-[11px] font-medium uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                {pa?.codecName || 'Direct Audio'}
              </span>
            </div>
          )}
        </div>

        <h1 className="mt-7 max-w-xl text-center text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {title}
        </h1>
        <div className="mt-1.5 flex items-center gap-2.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
          <span className={`eq-bars text-sky-400 ${state.paused || !state.active ? 'paused' : ''}`} aria-hidden="true">
            <span /><span /><span />
          </span>
          <p>
            {artist} {album ? `· ${album}` : ''}
          </p>
        </div>

        {state.lastError && (
          <div className="mt-4 flex max-w-md items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{state.lastError}</span>
          </div>
        )}

        {/* Audio track selector if multi-track container */}
        {audioTracks.length > 1 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {audioTracks.map((t) => (
              <button
                key={t.id}
                onClick={() => window.ump.selectTrack('audio', t.id)}
                className="rounded-lg px-2.5 py-1 text-[11px] font-medium"
                style={{
                  background: t.selected ? 'var(--accent)' : 'var(--bg-hover)',
                  color: t.selected ? '#fff' : 'var(--text-primary)',
                }}
              >
                Track #{t.id} {t.title || t.lang || ''}
              </button>
            ))}
          </div>
        )}

        {/* Speed pills */}
        <div className="mt-6 flex items-center gap-1.5">
          <Gauge className="mr-1 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              onClick={() => window.ump.setSpeed(sp)}
              className="rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums"
              style={{
                background: Math.abs(state.speed - sp) < 0.01 ? 'var(--accent)' : 'var(--bg-hover)',
                color: '#fff',
              }}
            >
              {sp}x
            </button>
          ))}
        </div>

        {/* Audio EQ presets */}
        <div className="mt-3 flex items-center gap-1.5">
          {AUDIO_EQ.map((eq) => (
            <button
              key={eq.id}
              onClick={() => void window.ump.setAudioEqPreset(eq.id)}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium"
              style={{
                background: state.audioEqPreset === eq.id ? 'var(--accent)' : 'var(--bg-hover)',
                color: '#fff',
              }}
            >
              {eq.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom controls */}
      <div
        className="shrink-0 border-t px-6 pt-3 pb-4"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="mb-3 flex items-center gap-3">
          <span className="w-12 text-right font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatTime(currentTime)}
          </span>
          <div className="relative flex flex-1 items-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--border-strong)' }}>
              <div className="h-full rounded-full" style={{ width: `${progress}%`, background: 'var(--accent)' }} />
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
              className="absolute inset-0 h-5 w-full cursor-pointer opacity-0"
            />
          </div>
          <span className="w-12 font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {formatTime(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="w-36 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {pa?.channelLayout || (pa?.channels ? `${pa.channels} channels` : 'Direct Output')}
          </div>

          <div className="flex items-center gap-2">
            {onPlayPrev && (
              <button onClick={onPlayPrev} className="rounded-lg p-2 hover:bg-white/10" title="Previous">
                <SkipBack className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => window.ump.seekTo(-seekStepSeconds, false)}
              className="rounded-lg px-2 py-1 text-[11px] hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              −{seekStepSeconds}s
            </button>
            <button
              onClick={() => window.ump.togglePause()}
              className="btn-primary flex h-12 w-12 items-center justify-center rounded-full"
            >
              {state.paused ? <Play className="ml-0.5 h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
            </button>
            <button
              onClick={() => window.ump.seekTo(seekStepSeconds, false)}
              className="rounded-lg px-2 py-1 text-[11px] hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              +{seekStepSeconds}s
            </button>
            {onPlayNext && (
              <button onClick={onPlayNext} className="rounded-lg p-2 hover:bg-white/10" title="Next">
                <SkipForward className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex w-36 items-center justify-end gap-2">
            <button onClick={() => window.ump.toggleMute()} className="rounded-lg p-1.5 hover:bg-white/10">
              {state.muted || state.volume === 0 ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={150}
              value={state.muted ? 0 : state.volume}
              onChange={(e) => window.ump.setVolume(Number(e.target.value))}
              className="ump-slider w-20"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
