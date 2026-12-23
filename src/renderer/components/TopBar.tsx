import React from 'react';
import {
  EyeOff,
  FilePlus2,
  FolderPlus,
  Info,
  Minus,
  Moon,
  Search,
  Square,
  Copy,
  Sun,
  X,
} from 'lucide-react';

interface TopBarProps {
  title: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
  hasActiveMedia: boolean;
  incognitoMode: boolean;
  onToggleIncognito: () => void;
  maximized: boolean;
  fullscreen: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onOpenFiles,
  onOpenFolder,
  theme,
  onToggleTheme,
  infoOpen,
  onToggleInfo,
  hasActiveMedia,
  incognitoMode,
  onToggleIncognito,
  maximized,
  fullscreen,
}) => {
  if (fullscreen) return null;

  return (
    <header
      className="drag-region flex h-12 shrink-0 items-center justify-between border-b pl-4"
      style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Left title */}
      <div className="flex min-w-0 items-center gap-3 pr-3">
        <span className="truncate text-[13px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {title}
        </span>
      </div>

      {/* Center search */}
      <div className="no-drag flex flex-1 items-center justify-center px-3">
        <div
          className="flex w-full max-w-md items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search..."
            className="w-full bg-transparent text-[12px] outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="rounded p-0.5 hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
              title="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Right actions + window controls */}
      <div className="no-drag flex h-full shrink-0 items-center gap-1">
        <button
          onClick={onOpenFiles}
          className="btn-primary flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[12px] font-semibold"
          title="Open (Ctrl+O)"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>Open</span>
        </button>

        <button
          onClick={onToggleIncognito}
          className={`btn-transition flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${
            incognitoMode
              ? 'border border-red-500/40 bg-red-500/20 text-red-300'
              : 'text-white/80 hover:bg-white/10'
          }`}
          title={incognitoMode ? 'Private mode ON (no history or cache saved)' : 'Enable private mode'}
        >
          <EyeOff className="h-3.5 w-3.5" />
          {incognitoMode && <span>Private</span>}
        </button>

        <button
          onClick={onOpenFolder}
          className="rounded-lg p-1.5 transition-colors"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          title="Open folder (Ctrl+Shift+O)"
        >
          <FolderPlus className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleTheme}
          className="rounded-lg p-1.5 transition-colors"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          onClick={onToggleInfo}
          disabled={!hasActiveMedia}
          className="rounded-lg p-1.5 transition-colors disabled:opacity-35"
          style={{
            background: infoOpen ? 'var(--bg-active)' : 'transparent',
            color: infoOpen ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title="Media info & HDR inspector (Ctrl+I)"
        >
          <Info className="h-4 w-4" />
        </button>

        {/* Window controls */}
        <div className="ml-2 flex h-full items-center border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            onClick={() => window.ump.minimizeWindow()}
            className="flex h-full w-11 items-center justify-center transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            title="Minimize"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => window.ump.maximizeWindow()}
            className="flex h-full w-11 items-center justify-center transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            title={maximized ? 'Restore' : 'Maximize'}
          >
            {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
          </button>
          <button
            onClick={() => window.ump.closeWindow()}
            className="flex h-full w-11 items-center justify-center transition-colors hover:bg-red-600 hover:text-white"
            style={{ color: 'var(--text-secondary)' }}
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
