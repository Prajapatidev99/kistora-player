import React, { useEffect, useState } from 'react';
import {
  Film,
  FolderSearch,
  Image as ImageIcon,
  ListPlus,
  Music,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { LibraryItem, Playlist } from '../../shared/types';
import { formatBytes, formatRelativeTime, formatResolutionLabel, formatTime } from '../utils/format';

interface MediaGridProps {
  items: LibraryItem[];
  playlists: Playlist[];
  emptyTitle?: string;
  emptySubtitle?: string;
  onOpenItem: (item: LibraryItem) => void;
  onRemoveItem?: (filePath: string) => void;
  onAddToPlaylist?: (playlistId: number, filePath: string) => void;
}

const ThumbnailBox: React.FC<{ item: LibraryItem }> = ({ item }) => {
  const [thumb, setThumb] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    window.ump
      .getThumbnail(item.filePath)
      .then((res) => {
        if (!cancelled) setThumb(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item.filePath]);

  const Icon = item.kind === 'video' ? Film : item.kind === 'image' ? ImageIcon : Music;
  const resLabel = formatResolutionLabel(item.width, item.height);

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-t-xl"
      style={{ background: 'linear-gradient(135deg, rgba(30,41,59,0.7), rgba(15,23,42,0.9))' }}
    >
      {thumb ? (
        <img
          src={thumb}
          alt={item.fileName}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Icon className="h-9 w-9 text-slate-500/70" />
        </div>
      )}

      {/* Play overlay on hover */}
      <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/40 group-hover:opacity-100">
        <div className="flex h-11 w-11 scale-90 items-center justify-center rounded-full bg-white text-black shadow-xl transition-transform duration-200 group-hover:scale-100">
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </div>
      </div>

      {/* Top badges */}
      <div className="absolute top-2 left-2 flex flex-wrap gap-1">
        {item.hdrFormat && (
          <span className="flex items-center gap-0.5 rounded bg-amber-500/90 px-1.5 py-0.5 text-[9.5px] font-bold text-black shadow">
            <Sparkles className="h-2.5 w-2.5" />
            {item.hdrFormat.includes('Dolby') ? 'DV' : item.hdrFormat}
          </span>
        )}
        {resLabel && item.kind === 'video' && (
          <span className="rounded bg-black/65 px-1.5 py-0.5 text-[9.5px] font-semibold text-white backdrop-blur">
            {resLabel}
          </span>
        )}
        {(item.extension === 'heic' || item.extension === 'heif') && (
          <span className="rounded bg-sky-500/90 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
            HEIC
          </span>
        )}
        {['dng', 'cr2', 'cr3', 'nef', 'arw', 'raf', 'orf', 'rw2', 'raw'].includes(item.extension) && (
          <span className="rounded bg-violet-500/90 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
            RAW
          </span>
        )}
      </div>

      {/* Bottom duration / ext */}
      <div className="absolute right-2 bottom-2 flex items-center gap-1">
        <span className="rounded bg-black/70 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-slate-100 backdrop-blur">
          {item.extension}
        </span>
        {item.duration != null && item.duration > 0 && (
          <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9.5px] text-white tabular-nums backdrop-blur">
            {formatTime(item.duration)}
          </span>
        )}
      </div>

      {/* Resume progress bar */}
      {item.duration != null && item.duration > 0 && item.lastPosition > 3 && (
        <div className="absolute right-0 bottom-0 left-0 h-1 bg-black/40">
          <div
            className="h-full"
            style={{
              width: `${Math.min(100, (item.lastPosition / item.duration) * 100)}%`,
              background: 'var(--accent)',
            }}
          />
        </div>
      )}
    </div>
  );
};

export const MediaGrid: React.FC<MediaGridProps> = ({
  items,
  playlists,
  emptyTitle = 'No files',
  emptySubtitle = '',
  onOpenItem,
  onRemoveItem,
  onAddToPlaylist,
}) => {
  const [menuFor, setMenuFor] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center"
        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
      >
        <Film className="mb-3 h-10 w-10" style={{ color: 'var(--text-muted)' }} />
        <div className="text-sm font-semibold text-white">
          {emptyTitle}
        </div>
        {emptySubtitle && (
          <p className="mt-1 max-w-sm text-xs text-white/80">
            {emptySubtitle}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item, idx) => (
        <div
          key={item.filePath}
          className="card-hover animate-fade-in group relative flex flex-col overflow-hidden rounded-xl border"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            animationDelay: `${Math.min(idx, 8) * 28}ms`,
          }}
        >
          <button
            onClick={() => onOpenItem(item)}
            className="w-full text-left focus:outline-none"
          >
            <ThumbnailBox item={item} />
            <div className="p-3">
              <div className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {item.fileName}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                <span className="truncate">
                  {item.codec ? item.codec.toUpperCase() : item.extension.toUpperCase()}
                  {item.fps ? ` · ${Math.round(item.fps)}fps` : ''}
                  {item.bitDepth && item.bitDepth > 8 ? ` · ${item.bitDepth}b` : ''}
                </span>
                <span className="shrink-0 tabular-nums">{formatBytes(item.fileSize)}</span>
              </div>
              {item.lastOpenedAt && (
                <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Opened {formatRelativeTime(item.lastOpenedAt)}
                  {item.deviceHint ? ` · ${item.deviceHint}` : ''}
                </div>
              )}
            </div>
          </button>

          {/* Hover action buttons */}
          <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            {onAddToPlaylist && playlists.length > 0 && (
              <div className="relative">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuFor((m) => (m === item.filePath ? null : item.filePath));
                  }}
                  className="rounded-md bg-black/70 p-1.5 text-white backdrop-blur hover:bg-sky-500"
                  title="Add to playlist"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                </button>
                {menuFor === item.filePath && (
                  <div
                    className="absolute right-0 z-20 mt-1 w-44 rounded-lg border p-1 shadow-xl"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        onClick={() => {
                          onAddToPlaylist(pl.id, item.filePath);
                          setMenuFor(null);
                        }}
                        className="w-full truncate rounded-md px-2.5 py-1.5 text-left text-[11.5px] hover:bg-white/10"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {pl.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                void window.ump.revealInExplorer(item.filePath);
              }}
              className="rounded-md bg-black/70 p-1.5 text-white backdrop-blur hover:bg-black"
              title="Reveal in Explorer"
            >
              <FolderSearch className="h-3.5 w-3.5" />
            </button>
            {onRemoveItem && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveItem(item.filePath);
                }}
                className="rounded-md bg-black/70 p-1.5 text-white backdrop-blur hover:bg-red-600"
                title="Remove from library (original file stays safe)"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
