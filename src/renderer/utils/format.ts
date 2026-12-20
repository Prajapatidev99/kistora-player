export function formatTime(seconds?: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val >= 10 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}

export function formatBitrate(bps?: number | null): string {
  if (!bps || bps <= 0) return '—';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  return `${Math.round(bps / 1000)} kbps`;
}

export function formatResolutionLabel(w?: number | null, h?: number | null): string {
  if (!w || !h) return '';
  if (w >= 7600 || h >= 4200) return '8K UHD';
  if (w >= 3800 || h >= 2100) return '4K UHD';
  if (w >= 2500 || h >= 1400) return '1440p QHD';
  if (w >= 1900 || h >= 1070) return '1080p FHD';
  if (w >= 1260 || h >= 710) return '720p HD';
  return `${w}×${h}`;
}

export function formatRelativeTime(ts?: number | null): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function fileBaseName(filePath: string): string {
  const norm = filePath.replace(/\\/g, '/');
  return norm.slice(norm.lastIndexOf('/') + 1);
}

export function folderPathOf(filePath: string): string {
  const norm = filePath.replace(/\\/g, '/');
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(0, idx) : filePath;
}
