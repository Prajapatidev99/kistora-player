import React, { useEffect, useState } from 'react';
import { ListMusic, Play, Plus, Trash2, X } from 'lucide-react';
import type { Playlist, PlaylistItem } from '../../shared/types';
import { fileBaseName } from '../utils/format';

interface PlaylistsViewProps {
  playlists: Playlist[];
  onRefresh: () => Promise<void>;
  onPlayQueue: (filePaths: string[], startIndex: number) => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  playlists,
  onRefresh,
  onPlayQueue,
}) => {
  const [newName, setNewName] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [items, setItems] = useState<PlaylistItem[]>([]);

  useEffect(() => {
    if (selectedId == null && playlists.length > 0) {
      setSelectedId(playlists[0].id);
    }
  }, [playlists, selectedId]);

  useEffect(() => {
    if (selectedId == null) {
      setItems([]);
      return;
    }
    void window.ump.getPlaylistItems(selectedId).then(setItems);
  }, [selectedId, playlists]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const pl = await window.ump.createPlaylist(newName.trim());
    setNewName('');
    await onRefresh();
    setSelectedId(pl.id);
  };

  const handleAddFiles = async () => {
    if (selectedId == null) return;
    const paths = await window.ump.openFilesDialog('all');
    for (const p of paths) {
      await window.ump.addToPlaylist(selectedId, p);
    }
    await onRefresh();
    setItems(await window.ump.getPlaylistItems(selectedId));
  };

  const handleDeletePlaylist = async (id: number) => {
    await window.ump.deletePlaylist(id);
    if (selectedId === id) setSelectedId(null);
    await onRefresh();
  };

  const handleRemoveItem = async (itemId: number) => {
    await window.ump.removeFromPlaylist(itemId);
    if (selectedId != null) {
      setItems(await window.ump.getPlaylistItems(selectedId));
    }
    await onRefresh();
  };

  const selected = playlists.find((p) => p.id === selectedId) || null;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left list of playlists */}
      <div
        className="flex w-72 shrink-0 flex-col border-r p-4"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <h2 className="mb-3 text-sm font-semibold">Playlists</h2>
        <div className="mb-3 flex gap-1.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleCreate()}
            placeholder="New playlist name..."
            className="min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 py-1.5 text-[12px] outline-none"
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <button
            onClick={() => void handleCreate()}
            className="btn-primary rounded-lg px-2.5 py-1.5"
            title="Create playlist"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {playlists.length === 0 && (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Create your first playlist above.
            </div>
          )}
          {playlists.map((pl) => (
            <div
              key={pl.id}
              onClick={() => setSelectedId(pl.id)}
              className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-[12.5px] transition-colors"
              style={{
                background: selectedId === pl.id ? 'var(--bg-active)' : 'transparent',
                color: selectedId === pl.id ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <ListMusic className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{pl.name}</div>
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {pl.itemCount} item{pl.itemCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeletePlaylist(pl.id);
                }}
                className="rounded p-1 opacity-60 hover:bg-red-500/20 hover:text-red-400 hover:opacity-100"
                title="Delete playlist"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Right items panel */}
      <div className="flex-1 overflow-y-auto p-6">
        {!selected ? (
          <div className="flex h-full flex-col items-center justify-center text-center" style={{ color: 'var(--text-muted)' }}>
            <ListMusic className="mb-3 h-10 w-10 opacity-60" />
            <div className="text-sm font-medium">Select or create a playlist</div>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold">{selected.name}</h1>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {items.length} file{items.length === 1 ? '' : 's'} · played in original quality
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void handleAddFiles()}
                  className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Files
                </button>
                <button
                  onClick={() => items.length > 0 && onPlayQueue(items.map((i) => i.filePath), 0)}
                  disabled={items.length === 0}
                  className="btn-primary flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Play All
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div
                className="rounded-xl border border-dashed py-14 text-center text-xs"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
              >
                Add videos, images, or audio files to this playlist.
              </div>
            ) : (
              <div className="space-y-1.5">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition-colors hover:bg-white/5"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      onClick={() => onPlayQueue(items.map((i) => i.filePath), idx)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="w-6 text-center text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-medium">
                          {fileBaseName(item.filePath)}
                        </div>
                        <div className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {item.filePath}
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => void handleRemoveItem(item.id)}
                      className="rounded p-1.5 opacity-60 hover:bg-red-500/20 hover:text-red-400 hover:opacity-100"
                      title="Remove from playlist"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
