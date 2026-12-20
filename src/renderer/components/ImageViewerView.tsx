import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DecodedImagePayload } from '../../shared/types';
import { fileBaseName } from '../utils/format';

interface ImageViewerViewProps {
  filePath: string;
  siblings: string[];
  slideshowIntervalSeconds: number;
  rawAutoBright: boolean;
  fullscreen: boolean;
  onSelectImage: (filePath: string) => void;
  onDecoded: (payload: DecodedImagePayload) => void;
  onToggleFullscreen: () => void;
  onBackToLibrary: () => void;
}

export const ImageViewerView: React.FC<ImageViewerViewProps> = ({
  filePath,
  siblings,
  slideshowIntervalSeconds,
  rawAutoBright,
  fullscreen,
  onSelectImage,
  onDecoded,
  onToggleFullscreen,
  onBackToLibrary,
}) => {
  const [payload, setPayload] = useState<DecodedImagePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1); // 1 = fit mode when fitMode=true, else scale multiplier
  const [fitMode, setFitMode] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [slideshow, setSlideshow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFitMode(true);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });

    window.ump
      .decodeImage(filePath, { autoBright: rawAutoBright })
      .then((res) => {
        if (cancelled) return;
        setPayload(res);
        if (res.error) {
          setError(res.error);
        } else {
          onDecoded(res);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filePath, rawAutoBright, onDecoded]);

  const currentIdx = siblings.findIndex((s) => s.toLowerCase() === filePath.toLowerCase());
  const hasPrev = siblings.length > 1 && currentIdx > 0;
  const hasNext = siblings.length > 1 && currentIdx >= 0 && currentIdx < siblings.length - 1;

  const goPrev = useCallback(() => {
    if (siblings.length <= 1) return;
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : siblings.length - 1;
    onSelectImage(siblings[prevIdx]);
  }, [siblings, currentIdx, onSelectImage]);

  const goNext = useCallback(() => {
    if (siblings.length <= 1) return;
    const nextIdx = currentIdx >= 0 && currentIdx < siblings.length - 1 ? currentIdx + 1 : 0;
    onSelectImage(siblings[nextIdx]);
  }, [siblings, currentIdx, onSelectImage]);

  useEffect(() => {
    if (!slideshow || siblings.length <= 1) return;
    const timer = setInterval(goNext, Math.max(1, slideshowIntervalSeconds) * 1000);
    return () => clearInterval(timer);
  }, [slideshow, siblings.length, slideshowIntervalSeconds, goNext]);

  // Keyboard shortcuts specific to image viewer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      else if (e.key === '+' || e.key === '=') { setFitMode(false); setZoom((z) => Math.min(8, z * 1.25)); }
      else if (e.key === '-') { setFitMode(false); setZoom((z) => Math.max(0.1, z / 1.25)); }
      else if (e.key === '0') { setFitMode(true); setZoom(1); setPan({ x: 0, y: 0 }); }
      else if (e.key === '1') { setFitMode(false); setZoom(1); setPan({ x: 0, y: 0 }); }
      else if (e.key === 'r' && !e.shiftKey) { setRotation((r) => (r + 90) % 360); }
      else if (e.key === 'R' && e.shiftKey) { setRotation((r) => (r + 270) % 360); }
      else if (e.key.toLowerCase() === 'p') { setSlideshow((s) => !s); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPrev, goNext]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setFitMode(false);
    setZoom((z) => Math.max(0.1, Math.min(10, z * factor)));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || fitMode) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({
      x: dragOrigin.current.panX + (e.clientX - dragOrigin.current.x),
      y: dragOrigin.current.panY + (e.clientY - dragOrigin.current.y),
    });
  };

  const handleMouseUp = () => setDragging(false);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ background: '#000000' }}>
      {/* Slim header strip */}
      {!fullscreen && (
        <div
          className="flex h-10 shrink-0 items-center justify-between border-b px-3"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={onBackToLibrary}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium"
              style={{ color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Library
            </button>
            <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {fileBaseName(filePath)}
            </span>
            {siblings.length > 1 && currentIdx >= 0 && (
              <span className="shrink-0 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {currentIdx + 1} / {siblings.length}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {payload?.isHEIF && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                HEIC/HEIF
              </span>
            )}
            {payload?.isRAW && (
              <span className="flex items-center gap-1 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                <Sparkles className="h-2.5 w-2.5" />
                RAW / ProRAW
              </span>
            )}
            {payload?.width ? (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-200">
                {payload.width}×{payload.height}
              </span>
            ) : null}
            {payload?.bitDepth ? (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                {payload.bitDepth}-bit
              </span>
            ) : null}
            {payload?.decodeTimeMs != null && !loading && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300 tabular-nums">
                {payload.decodeTimeMs}ms
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main canvas */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden"
        style={{ cursor: fitMode ? 'default' : dragging ? 'grabbing' : 'grab' }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={() => {
          if (fitMode) {
            setFitMode(false);
            setZoom(2);
          } else {
            setFitMode(true);
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }
        }}
      >
        {loading && (
          <div className="flex flex-col items-center gap-3 text-white">
            <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
            <span className="text-[12.5px]">Loading...</span>
          </div>
        )}

        {!loading && error && (
          <div className="max-w-lg rounded-2xl border border-red-500/40 bg-red-500/15 p-6 text-center text-red-200">
            <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-red-400" />
            <div className="text-sm font-semibold text-white">Cannot open image</div>
            <div className="mt-1.5 text-xs text-red-300">{error}</div>
          </div>
        )}

        {!loading && !error && payload?.dataUrl && (
          <img
            src={payload.dataUrl}
            alt={fileBaseName(filePath)}
            draggable={false}
            className="animate-fade-in select-none transition-transform duration-100 ease-out"
            style={{
              maxWidth: fitMode ? '100%' : 'none',
              maxHeight: fitMode ? '100%' : 'none',
              objectFit: 'contain',
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${fitMode ? 1 : zoom}) rotate(${rotation}deg)`,
            }}
          />
        )}

        {/* Left/Right floating nav arrows */}
        {siblings.length > 1 && (
          <>
            <button
              onClick={goPrev}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2.5 text-white backdrop-blur transition-colors hover:bg-black/80"
              title="Previous image (←)"
              disabled={!hasPrev && siblings.length <= 1}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={goNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2.5 text-white backdrop-blur transition-colors hover:bg-black/80"
              title="Next image (→)"
              disabled={!hasNext && siblings.length <= 1}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Bottom control dock */}
      <div
        className="flex shrink-0 items-center justify-between border-t px-4 py-2.5"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span className="truncate max-w-xs">{payload?.decoderUsed || 'Native Image Decoder'}</span>
          {payload?.rawPipeline && <span className="hidden lg:inline">· {payload.rawPipeline}</span>}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => { setFitMode(false); setZoom((z) => Math.max(0.1, z / 1.25)); }}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Zoom out (-)"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-12 text-center text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {fitMode ? 'Fit' : `${Math.round(zoom * 100)}%`}
          </span>
          <button
            onClick={() => { setFitMode(false); setZoom((z) => Math.min(10, z * 1.25)); }}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Zoom in (+)"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            onClick={() => { setFitMode(true); setZoom(1); setPan({ x: 0, y: 0 }); }}
            className="rounded-lg px-2 py-1 text-[11px] font-medium hover:bg-white/10"
            style={{ color: fitMode ? 'var(--accent)' : 'var(--text-secondary)' }}
            title="Fit to screen (0)"
          >
            Fit
          </button>
          <button
            onClick={() => { setFitMode(false); setZoom(1); setPan({ x: 0, y: 0 }); }}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium hover:bg-white/10"
            style={{ color: !fitMode && Math.abs(zoom - 1) < 0.01 ? 'var(--accent)' : 'var(--text-secondary)' }}
            title="Actual size 1:1 (1)"
          >
            <Scan className="h-3.5 w-3.5" /> 1:1
          </button>
          <div className="mx-1 h-4 w-px" style={{ background: 'var(--border-strong)' }} />
          <button
            onClick={() => setRotation((r) => (r + 270) % 360)}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Rotate counter-clockwise (Shift+R)"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Rotate clockwise (R)"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <div className="mx-1 h-4 w-px" style={{ background: 'var(--border-strong)' }} />
          <button
            onClick={() => setSlideshow((s) => !s)}
            disabled={siblings.length <= 1}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium disabled:opacity-40"
            style={{
              background: slideshow ? 'var(--accent)' : 'var(--bg-hover)',
              color: slideshow ? '#fff' : 'var(--text-primary)',
            }}
            title="Toggle slideshow (P)"
          >
            {slideshow ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            Slideshow
          </button>
          <button
            onClick={onToggleFullscreen}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Fullscreen (F / F11)"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
