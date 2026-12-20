import React from 'react';
import {
  Camera,
  CheckCircle2,
  FilePlus2,
  Film,
  FolderPlus,
  Music,
  Upload,
  XCircle,
} from 'lucide-react';
import type { EngineStatus, LibraryItem, Playlist } from '../../shared/types';
import { KistoraLogo } from './KistoraLogo';
import { MediaGrid } from './MediaGrid';

interface HomeViewProps {
  recent: LibraryItem[];
  playlists: Playlist[];
  counts: { videos: number; images: number; audio: number };
  engineStatus: EngineStatus | null;
  onOpenFiles: (kind?: 'all' | 'video' | 'image' | 'audio') => void;
  onOpenFolder: () => void;
  onOpenItem: (item: LibraryItem) => void;
  onRemoveItem: (filePath: string) => void;
  onAddToPlaylist: (playlistId: number, filePath: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  recent,
  playlists,
  counts,
  engineStatus,
  onOpenFiles,
  onOpenFolder,
  onOpenItem,
  onRemoveItem,
  onAddToPlaylist,
}) => {
  const engines = engineStatus
    ? [
        { label: 'mpv', ok: engineStatus.mpv.available },
        { label: 'FFmpeg', ok: engineStatus.ffmpeg.available },
        { label: 'ImageMagick', ok: engineStatus.magick.available },
      ]
    : [];

  return (
    <div className="h-full overflow-y-auto p-6">
      {/* Minimal Pure-Black Hero */}
      <div
        className="animate-fade-in relative overflow-hidden rounded-3xl border p-7"
        style={{
          background:
            'radial-gradient(circle at 88% 12%, rgba(124,58,237,0.16), transparent 45%), radial-gradient(circle at 12% 92%, rgba(79,70,229,0.14), transparent 45%), var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3.5">
              <KistoraLogo size={48} className="shrink-0" />
              <h1 className="text-3xl font-bold tracking-tight text-white">
                Kistora
              </h1>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                onClick={() => onOpenFiles('all')}
                className="btn-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold"
              >
                <FilePlus2 className="h-4 w-4" />
                Open Media
              </button>
              <button
                onClick={onOpenFolder}
                className="btn-secondary flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-medium"
              >
                <FolderPlus className="h-4 w-4" />
                Open Folder
              </button>
            </div>

            {engines.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {engines.map((e) => (
                  <div
                    key={e.label}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      e.ok
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {e.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                    <span>{e.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Minimal drop zone */}
          <div
            className="card-hover flex w-full shrink-0 flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center lg:w-60"
            style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
          >
            <Upload className="animate-float-gentle mb-2 h-7 w-7 text-violet-400" />
            <div className="text-[13px] font-semibold text-white">Drop files here</div>
          </div>
        </div>
      </div>

      {/* Category counters */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          onClick={() => onOpenFiles('video')}
          className="card-hover animate-fade-in flex items-center gap-4 rounded-2xl border p-4 text-left"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', animationDelay: '40ms' }}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
            <Film className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums text-white">{counts.videos}</div>
            <div className="text-xs font-medium text-white">Videos</div>
          </div>
        </button>

        <button
          onClick={() => onOpenFiles('image')}
          className="card-hover animate-fade-in flex items-center gap-4 rounded-2xl border p-4 text-left"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', animationDelay: '80ms' }}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums text-white">{counts.images}</div>
            <div className="text-xs font-medium text-white">Images</div>
          </div>
        </button>

        <button
          onClick={() => onOpenFiles('audio')}
          className="card-hover animate-fade-in flex items-center gap-4 rounded-2xl border p-4 text-left"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', animationDelay: '120ms' }}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
            <Music className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums text-white">{counts.audio}</div>
            <div className="text-xs font-medium text-white">Audio</div>
          </div>
        </button>
      </div>

      {/* Recently Opened */}
      <div className="mt-7">
        <h2 className="mb-3 text-sm font-semibold text-white">Recent</h2>
        <MediaGrid
          items={recent}
          playlists={playlists}
          emptyTitle="No recent files"
          emptySubtitle=""
          onOpenItem={onOpenItem}
          onRemoveItem={onRemoveItem}
          onAddToPlaylist={onAddToPlaylist}
        />
      </div>
    </div>
  );
};
