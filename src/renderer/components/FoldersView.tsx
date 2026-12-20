import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  Film,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Music,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { FolderEntry, WatchedFolder } from '../../shared/types';
import { formatBytes } from '../utils/format';

interface FoldersViewProps {
  onOpenFile: (filePath: string) => void;
  onLibraryChanged: () => Promise<void>;
}

export const FoldersView: React.FC<FoldersViewProps> = ({ onOpenFile, onLibraryChanged }) => {
  const [watched, setWatched] = useState<WatchedFolder[]>([]);
  const [currentDir, setCurrentDir] = useState<string | null>(null);
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [entries, setEntries] = useState<FolderEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const loadWatched = async () => {
    const list = await window.ump.getWatchedFolders();
    setWatched(list);
    if (!currentDir && list.length > 0) {
      void navigate(list[0].folderPath);
    }
  };

  useEffect(() => {
    void loadWatched();
  }, []);

  const navigate = async (dir: string) => {
    setError(null);
    setScanMsg(null);
    const res = await window.ump.browseFolder(dir);
    setCurrentDir(dir);
    setParentDir(res.parent);
    setEntries(res.entries);
    if (res.error) setError(res.error);
  };

  const handleAddFolder = async () => {
    const picked = await window.ump.openFolderDialog();
    if (!picked) return;
    await window.ump.addWatchedFolder(picked);
    await loadWatched();
    await navigate(picked);
  };

  const handleScan = async (dir: string) => {
    setScanning(true);
    setScanMsg(null);
    try {
      const res = await window.ump.scanFolder(dir);
      setScanMsg(`Indexed ${res.added} of ${res.scanned} media files into local SQLite library.`);
      await onLibraryChanged();
      await loadWatched();
    } finally {
      setScanning(false);
    }
  };

  const handleRemove = async (id: number) => {
    await window.ump.removeWatchedFolder(id);
    await loadWatched();
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Watched folders sidebar */}
      <div
        className="flex w-72 shrink-0 flex-col border-r p-4"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Folders</h2>
          <button
            onClick={() => void handleAddFolder()}
            className="btn-primary flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
          >
            <FolderPlus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {watched.length === 0 && (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Add a local folder, camera SD card, or USB drive to browse directly.
            </div>
          )}
          {watched.map((wf) => (
            <div
              key={wf.id}
              onClick={() => void navigate(wf.folderPath)}
              className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-[12px]"
              style={{
                background: currentDir === wf.folderPath ? 'var(--bg-active)' : 'transparent',
                color: currentDir === wf.folderPath ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Folder className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{wf.label}</div>
                  <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {wf.folderPath}
                  </div>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleRemove(wf.id);
                }}
                className="rounded p-1 opacity-60 hover:bg-red-500/20 hover:text-red-400 hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Directory browser */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {parentDir && (
              <button
                onClick={() => void navigate(parentDir)}
                className="rounded-lg p-1.5 hover:bg-white/10"
                title="Parent directory"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
            <span className="truncate font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
              {currentDir || 'No folder selected'}
            </span>
          </div>
          {currentDir && (
            <button
              onClick={() => void handleScan(currentDir)}
              disabled={scanning}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11.5px] font-medium disabled:opacity-50"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              {scanning ? 'Scanning...' : 'Index to Library'}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {scanMsg && (
            <div className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {scanMsg}
            </div>
          )}
          {error && (
            <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {!currentDir ? (
            <div className="flex h-full flex-col items-center justify-center text-center" style={{ color: 'var(--text-muted)' }}>
              <Folder className="mb-3 h-12 w-12 opacity-40" />
              <div className="text-sm font-medium">Browse folders directly without moving or copying files</div>
              <button
                onClick={() => void handleAddFolder()}
                className="btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Choose a Folder
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-16 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No supported media files or subfolders in this directory.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map((e) => {
                const Icon = e.isDirectory
                  ? Folder
                  : e.kind === 'video'
                    ? Film
                    : e.kind === 'image'
                      ? ImageIcon
                      : Music;
                const iconColor = e.isDirectory
                  ? 'text-amber-400'
                  : e.kind === 'video'
                    ? 'text-sky-400'
                    : e.kind === 'image'
                      ? 'text-violet-400'
                      : 'text-emerald-400';

                return (
                  <button
                    key={e.path}
                    onClick={() => (e.isDirectory ? void navigate(e.path) : onOpenFile(e.path))}
                    className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors hover:bg-white/5"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <Icon className={`h-5 w-5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium">{e.name}</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {e.isDirectory ? 'Folder' : `${e.extension.toUpperCase()} · ${formatBytes(e.size)}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
