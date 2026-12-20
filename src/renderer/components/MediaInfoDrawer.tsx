import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FolderSearch,
  Hash,
  Info,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { HashVerificationResult, MediaInfo, PlaybackState } from '../../shared/types';
import { formatBitrate, formatBytes, formatResolutionLabel, formatTime } from '../utils/format';

interface MediaInfoDrawerProps {
  info: MediaInfo | null;
  playbackState?: PlaybackState | null;
  exifOverride?: Record<string, string>;
  decoderOverride?: string;
  onClose: () => void;
}

const Row: React.FC<{ label: string; value?: string | number | null; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => {
  if (value == null || value === '') return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-[11.5px]">
      <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <span
        className={`min-w-0 break-all text-right font-medium ${mono ? 'font-mono text-[10.5px]' : ''}`}
        style={{ color: 'var(--text-primary)' }}
      >
        {String(value)}
      </span>
    </div>
  );
};

export const MediaInfoDrawer: React.FC<MediaInfoDrawerProps> = ({
  info,
  playbackState,
  exifOverride,
  decoderOverride,
  onClose,
}) => {
  const [hashResult, setHashResult] = useState<HashVerificationResult | null>(null);
  const [hashing, setHashing] = useState(false);
  const [hashError, setHashError] = useState<string | null>(null);

  if (!info) return null;

  const pv = info.primaryVideo;
  const pa = info.primaryAudio;
  const im = info.imageMeta;
  const exif = exifOverride || im?.exif || {};
  const exifEntries = Object.entries(exif).slice(0, 60);

  const handleComputeHash = async () => {
    setHashing(true);
    setHashError(null);
    try {
      const res = await window.ump.computeFileHash(info.filePath);
      setHashResult(res);
    } catch (err) {
      setHashError(err instanceof Error ? err.message : String(err));
    } finally {
      setHashing(false);
    }
  };

  return (
    <aside
      className="animate-drawer-in flex h-full w-80 shrink-0 flex-col border-l"
      style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <span className="text-[13px] font-semibold">Media Inspector</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 hover:opacity-80"
          style={{ color: 'var(--text-muted)' }}
          title="Close inspector (Ctrl+I)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Title & smart badges */}
        <div>
          <div className="break-words text-[13px] font-semibold leading-snug">{info.fileName}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {info.detectedKind}
            </span>
            {pv?.hdrFormat && (
              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                <Sparkles className="mr-1 inline h-2.5 w-2.5" />
                {pv.hdrFormat}
              </span>
            )}
            {info.isAppleProRAW && (
              <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-400">
                Apple ProRAW
              </span>
            )}
            {info.isLivePhotoVideo && (
              <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400">
                Live Photo
              </span>
            )}
            {info.isSlowMotion && (
              <span className="rounded-md bg-pink-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-pink-400">
                Slow-Mo
              </span>
            )}
            {info.isCinematic && (
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                Cinematic
              </span>
            )}
            {info.deviceHint && (
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
              >
                {info.deviceHint}
              </span>
            )}
          </div>
        </div>

        {/* Warning banners — Red */}
        {!info.extensionMatchesContainer && (
          <div className="flex gap-2 rounded-lg border border-red-500/40 bg-red-500/15 p-2.5 text-[11px] text-red-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
            <span>
              Extension <b>.{info.extension}</b> mismatches container (<b>{info.containerFormat}</b>).
            </span>
          </div>
        )}
        {(info.unsupportedCodecWarning || info.probeError) && (
          <div className="flex gap-2 rounded-lg border border-red-500/40 bg-red-500/15 p-2.5 text-[11px] text-red-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
            <span>{info.unsupportedCodecWarning || info.probeError}</span>
          </div>
        )}

        {/* Decoder pipeline */}
        <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            <Cpu className="h-3.5 w-3.5" />
            Active Decode Pipeline
          </div>
          <div className="text-[12px] font-medium" style={{ color: 'var(--accent)' }}>
            {decoderOverride || info.selectedDecoder}
          </div>
          {playbackState?.active && playbackState.filePath === info.filePath && (
            <div className="mt-2 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <Row label="HW Accel Active" value={playbackState.hwdecCurrent || 'Software'} />
              <Row label="HDR Output" value={playbackState.hdrActive ? 'Active (BT.2020 / PQ / HLG)' : 'SDR'} />
              <Row label="Dropped Frames" value={playbackState.droppedFrames} />
              <Row label="Pixel Format" value={playbackState.pixelFormat} mono />
            </div>
          )}
        </section>

        {/* General file info */}
        <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            Container & File
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <Row label="Extension" value={`.${info.extension.toUpperCase()}`} />
            <Row label="Actual Container" value={info.containerFormat} mono />
            <Row label="File Size" value={formatBytes(info.fileSize)} />
            {info.duration != null && info.duration > 0 && (
              <Row label="Duration" value={formatTime(info.duration)} />
            )}
            {info.bitrate != null && <Row label="Overall Bitrate" value={formatBitrate(info.bitrate)} />}
            {info.creationTime && <Row label="Recorded" value={info.creationTime} />}
          </div>
          <button
            onClick={() => window.ump.revealInExplorer(info.filePath)}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11.5px] font-medium transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <FolderSearch className="h-3.5 w-3.5" />
            Reveal in File Explorer
          </button>
        </section>

        {/* Video stream */}
        {pv && (
          <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Video Stream
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              <Row label="Codec" value={`${pv.codecName.toUpperCase()}${pv.profile ? ` (${pv.profile})` : ''}`} />
              <Row
                label="Resolution"
                value={`${pv.width} × ${pv.height} ${formatResolutionLabel(pv.width, pv.height) ? `· ${formatResolutionLabel(pv.width, pv.height)}` : ''}`}
              />
              <Row
                label="Frame Rate"
                value={pv.frameRate ? `${pv.frameRate.toFixed(3)} FPS ${pv.isVFR ? '(VFR)' : '(CFR)'}` : undefined}
              />
              <Row label="Bit Depth" value={pv.bitDepth ? `${pv.bitDepth}-bit` : undefined} />
              <Row label="Pixel Format" value={pv.pixelFormat} mono />
              <Row label="Bitrate" value={formatBitrate(pv.bitrate)} />
              <Row label="Color Space" value={pv.colorSpace} mono />
              <Row label="Primaries" value={pv.colorPrimaries} mono />
              <Row label="Transfer" value={pv.colorTransfer} mono />
              <Row label="Color Range" value={pv.colorRange} />
              {pv.rotation != null && pv.rotation !== 0 && <Row label="Rotation" value={`${pv.rotation}°`} />}
              {pv.hdrFormat && <Row label="HDR Format" value={pv.hdrFormat} />}
              {pv.hdrMetadata?.maxCLL != null && <Row label="MaxCLL / MaxFALL" value={`${pv.hdrMetadata.maxCLL} / ${pv.hdrMetadata.maxFALL ?? '—'} nits`} />}
            </div>
          </section>
        )}

        {/* Audio streams */}
        {info.audioStreams.length > 0 && (
          <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Audio Streams ({info.audioStreams.length})
            </div>
            {info.audioStreams.map((a, i) => (
              <div
                key={a.index}
                className={i > 0 ? 'mt-2 border-t pt-2' : ''}
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                  Track #{i + 1} {a.language ? `· ${a.language.toUpperCase()}` : ''} {a.title ? `— ${a.title}` : ''}
                </div>
                <Row label="Codec" value={a.codecName.toUpperCase()} />
                <Row label="Sample Rate" value={a.sampleRate ? `${(a.sampleRate / 1000).toFixed(1)} kHz` : undefined} />
                <Row label="Channels" value={a.channelLayout || (a.channels ? `${a.channels} ch` : undefined)} />
                <Row label="Bit Depth" value={a.bitDepth ? `${a.bitDepth}-bit` : undefined} />
                <Row label="Bitrate" value={formatBitrate(a.bitrate)} />
              </div>
            ))}
          </section>
        )}

        {/* Subtitles */}
        {info.subtitleStreams.length > 0 && (
          <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Embedded Subtitles ({info.subtitleStreams.length})
            </div>
            {info.subtitleStreams.map((s, i) => (
              <Row
                key={s.index}
                label={`#${i + 1} ${s.language?.toUpperCase() || 'UND'}`}
                value={`${s.codecName.toUpperCase()}${s.title ? ` · ${s.title}` : ''}`}
              />
            ))}
          </section>
        )}

        {/* Image Metadata & EXIF */}
        {im && (
          <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Image Specifications
            </div>
            <Row label="Dimensions" value={im.width && im.height ? `${im.width} × ${im.height} px` : 'Vector'} />
            <Row label="Format" value={im.format} />
            <Row label="Color Space" value={im.colorSpace} />
            <Row label="Bit Depth" value={im.bitDepth ? `${im.bitDepth}-bit` : undefined} />
            <Row label="Alpha Channel" value={im.hasAlpha ? 'Yes' : 'No'} />
            {im.frameCount && im.frameCount > 1 && <Row label="Frames / Layers" value={im.frameCount} />}
          </section>
        )}

        {exifEntries.length > 0 && (
          <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              EXIF / Camera Metadata
            </div>
            <div className="max-h-64 divide-y overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
              {exifEntries.map(([k, v]) => (
                <Row key={k} label={k} value={v} />
              ))}
            </div>
          </section>
        )}

        {/* Original File Integrity SHA-256 */}
        <section className="rounded-xl border p-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            SHA-256 Verify
          </div>
          <button
            onClick={handleComputeHash}
            disabled={hashing}
            className="btn-primary mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold disabled:opacity-50"
          >
            <Hash className="h-3.5 w-3.5" />
            {hashing ? 'Hashing...' : 'Verify Integrity'}
          </button>
          {hashError && <div className="mt-2 text-[11px] text-red-400">{hashError}</div>}
          {hashResult && hashResult.filePath === info.filePath && (
            <div className="mt-2 rounded-lg bg-emerald-500/10 p-2 text-[10px]">
              <div className="flex items-center gap-1 font-semibold text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> Read-only hash verified
              </div>
              <div className="mt-1 break-all font-mono text-emerald-200">{hashResult.sha256}</div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
