import React from 'react';
import {
  Clock,
  Film,
  FolderOpen,
  Home,
  Image as ImageIcon,
  ListMusic,
  Music,
  Settings,
  ShieldCheck,
} from 'lucide-react';

import { KistoraLogo } from './KistoraLogo';

export type NavSection =
  | 'home'
  | 'videos'
  | 'images'
  | 'audio'
  | 'recent'
  | 'playlists'
  | 'folders'
  | 'settings'
  | 'player-video'
  | 'player-image'
  | 'player-audio';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  hasActiveVideo: boolean;
  hasActiveImage: boolean;
  hasActiveAudio: boolean;
  counts: { videos: number; images: number; audio: number; recent: number; playlists: number };
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'library' | 'manage';
}> = [
  { id: 'home', label: 'Home', icon: Home, group: 'library' },
  { id: 'videos', label: 'Videos', icon: Film, group: 'library' },
  { id: 'images', label: 'Images', icon: ImageIcon, group: 'library' },
  { id: 'audio', label: 'Audio', icon: Music, group: 'library' },
  { id: 'recent', label: 'Recently Opened', icon: Clock, group: 'library' },
  { id: 'playlists', label: 'Playlists', icon: ListMusic, group: 'manage' },
  { id: 'folders', label: 'Folders', icon: FolderOpen, group: 'manage' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'manage' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  hasActiveVideo,
  hasActiveImage,
  hasActiveAudio,
  counts,
}) => {
  const getCount = (id: NavSection): number | null => {
    if (id === 'videos' && counts.videos > 0) return counts.videos;
    if (id === 'images' && counts.images > 0) return counts.images;
    if (id === 'audio' && counts.audio > 0) return counts.audio;
    if (id === 'recent' && counts.recent > 0) return counts.recent;
    if (id === 'playlists' && counts.playlists > 0) return counts.playlists;
    return null;
  };

  return (
    <aside
      className="flex h-full w-60 shrink-0 flex-col border-r"
      style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Brand header */}
      <div className="group flex items-center gap-3 px-4 pt-4 pb-3">
        <KistoraLogo size={34} className="shrink-0 shadow-md transition-transform duration-200 group-hover:scale-105" />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold tracking-tight text-white">
            Kistora
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
        <div className="space-y-0.5">
          <div
            className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Library
          </div>
          {NAV_ITEMS.filter((i) => i.group === 'library').map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const count = getCount(item.id);
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className="btn-transition flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium"
                style={{
                  background: isActive ? 'var(--bg-active)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count != null && (
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] tabular-nums"
                    style={{
                      background: isActive ? 'var(--accent-soft)' : 'var(--bg-hover)',
                      color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-0.5">
          <div
            className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Manage
          </div>
          {NAV_ITEMS.filter((i) => i.group === 'manage').map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const count = getCount(item.id);
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className="btn-transition flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium"
                style={{
                  background: isActive ? 'var(--bg-active)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count != null && (
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] tabular-nums"
                    style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active playback quick-jump */}
        {(hasActiveVideo || hasActiveImage || hasActiveAudio) && (
          <div className="space-y-1 pt-1">
            <div
              className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Active Stage
            </div>
            {hasActiveVideo && (
              <button
                onClick={() => onSelect('player-video')}
                className="btn-transition flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium"
                style={{
                  background: active === 'player-video' ? 'var(--bg-active)' : 'var(--bg-hover)',
                  color: active === 'player-video' ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse-soft" />
                  Video Player
                </span>
                <span className="eq-bars text-emerald-400" aria-hidden="true">
                  <span /><span /><span />
                </span>
              </button>
            )}
            {hasActiveImage && (
              <button
                onClick={() => onSelect('player-image')}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors"
                style={{
                  background: active === 'player-image' ? 'var(--bg-active)' : 'var(--bg-hover)',
                  color: active === 'player-image' ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Image Viewer
              </button>
            )}
            {hasActiveAudio && (
              <button
                onClick={() => onSelect('player-audio')}
                className="btn-transition flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium"
                style={{
                  background: active === 'player-audio' ? 'var(--bg-active)' : 'var(--bg-hover)',
                  color: active === 'player-audio' ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-violet-400 animate-pulse-soft" />
                  Audio Player
                </span>
                <span className="eq-bars text-violet-400" aria-hidden="true">
                  <span /><span /><span />
                </span>
              </button>
            )}
          </div>
        )}
      </nav>
    </aside>
  );
};
