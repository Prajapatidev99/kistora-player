export type MediaKind = 'video' | 'image' | 'audio' | 'subtitle' | 'unknown';

export interface FormatEntry {
  ext: string;
  kind: MediaKind;
  label: string;
  priority?: 'iphone' | 'raw' | 'hdr' | 'lossless' | 'standard';
  mime?: string;
}

export const VIDEO_EXTENSIONS = [
  'mp4', 'mov', 'mkv', 'avi', 'divx', 'webm', 'wmv', 'flv', 'mpeg', 'mpg',
  'vob', 'm4v', '3gp', 'ts', 'mts', 'm2ts', 'asf', 'ogv',
] as const;

export const IMAGE_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif', 'bmp', 'tiff',
  'tif', 'avif', 'jxl', 'ico', 'svg', 'dng', 'raw', 'cr2', 'cr3',
  'nef', 'arw', 'raf', 'orf', 'rw2', 'psd',
] as const;

export const RAW_IMAGE_EXTENSIONS = [
  'dng', 'raw', 'cr2', 'cr3', 'nef', 'arw', 'raf', 'orf', 'rw2',
] as const;

export const HEIF_IMAGE_EXTENSIONS = ['heic', 'heif', 'hif'] as const;

export const AUDIO_EXTENSIONS = [
  'mp3', 'wav', 'flac', 'aac', 'm4a', 'alac', 'aiff', 'aif', 'ogg',
  'opus', 'wma', 'ac3', 'dts', 'amr',
] as const;

export const SUBTITLE_EXTENSIONS = ['srt', 'ass', 'ssa', 'sub', 'vtt'] as const;

export const VIDEO_SET = new Set<string>(VIDEO_EXTENSIONS);
export const IMAGE_SET = new Set<string>(IMAGE_EXTENSIONS);
export const RAW_SET = new Set<string>(RAW_IMAGE_EXTENSIONS);
export const HEIF_SET = new Set<string>(HEIF_IMAGE_EXTENSIONS);
export const AUDIO_SET = new Set<string>(AUDIO_EXTENSIONS);
export const SUBTITLE_SET = new Set<string>(SUBTITLE_EXTENSIONS);

export const ALL_MEDIA_EXTENSIONS: string[] = [
  ...VIDEO_EXTENSIONS,
  ...IMAGE_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
];

export const ALL_MEDIA_SET = new Set<string>(ALL_MEDIA_EXTENSIONS);

export function getExtension(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const base = normalized.slice(normalized.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function classifyByExtension(filePath: string): MediaKind {
  const ext = getExtension(filePath);
  if (VIDEO_SET.has(ext)) return 'video';
  if (IMAGE_SET.has(ext) || HEIF_SET.has(ext)) return 'image';
  if (AUDIO_SET.has(ext)) return 'audio';
  if (SUBTITLE_SET.has(ext)) return 'subtitle';
  return 'unknown';
}

export function isRawImage(filePath: string): boolean {
  return RAW_SET.has(getExtension(filePath));
}

export function isHeifImage(filePath: string): boolean {
  return HEIF_SET.has(getExtension(filePath));
}

export function isBrowserNativeImage(filePath: string): boolean {
  const ext = getExtension(filePath);
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'ico', 'svg', 'avif'].includes(ext);
}

export function getMimeFromExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'bmp':
      return 'image/bmp';
    case 'ico':
      return 'image/x-icon';
    case 'svg':
      return 'image/svg+xml';
    case 'avif':
      return 'image/avif';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    case 'jxl':
      return 'image/jxl';
    case 'tiff':
    case 'tif':
      return 'image/tiff';
    case 'mp4':
    case 'm4v':
      return 'video/mp4';
    case 'mov':
      return 'video/quicktime';
    case 'mkv':
      return 'video/x-matroska';
    case 'webm':
      return 'video/webm';
    case 'avi':
      return 'video/x-msvideo';
    case 'wmv':
      return 'video/x-ms-wmv';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'flac':
      return 'audio/flac';
    case 'aac':
      return 'audio/aac';
    case 'm4a':
      return 'audio/mp4';
    case 'ogg':
    case 'opus':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

export const FORMAT_CATALOG: FormatEntry[] = [
  // Videos
  { ext: 'mov', kind: 'video', label: 'QuickTime Movie (iPhone/macOS)', priority: 'iphone', mime: 'video/quicktime' },
  { ext: 'mp4', kind: 'video', label: 'MPEG-4 Part 14', priority: 'iphone', mime: 'video/mp4' },
  { ext: 'mkv', kind: 'video', label: 'Matroska Video', priority: 'hdr', mime: 'video/x-matroska' },
  { ext: 'm4v', kind: 'video', label: 'iTunes / Apple Video', priority: 'iphone' },
  { ext: 'avi', kind: 'video', label: 'AVI Container', priority: 'standard' },
  { ext: 'divx', kind: 'video', label: 'DivX Video (AVI/MPEG-4)', priority: 'standard' },
  { ext: 'webm', kind: 'video', label: 'WebM (VP8/VP9/AV1)', priority: 'standard' },
  { ext: 'wmv', kind: 'video', label: 'Windows Media Video', priority: 'standard' },
  { ext: 'flv', kind: 'video', label: 'Flash Video', priority: 'standard' },
  { ext: 'mpeg', kind: 'video', label: 'MPEG Program Stream', priority: 'standard' },
  { ext: 'mpg', kind: 'video', label: 'MPEG Video', priority: 'standard' },
  { ext: 'vob', kind: 'video', label: 'DVD Video Object', priority: 'standard' },
  { ext: '3gp', kind: 'video', label: '3GPP Mobile Video', priority: 'standard' },
  { ext: 'ts', kind: 'video', label: 'MPEG Transport Stream', priority: 'standard' },
  { ext: 'mts', kind: 'video', label: 'AVCHD Transport Stream', priority: 'standard' },
  { ext: 'm2ts', kind: 'video', label: 'Blu-ray BDAV Stream', priority: 'hdr' },
  { ext: 'asf', kind: 'video', label: 'Advanced Systems Format', priority: 'standard' },
  { ext: 'ogv', kind: 'video', label: 'Ogg Video', priority: 'standard' },
  // Images
  { ext: 'heic', kind: 'image', label: 'High Efficiency Image (iPhone)', priority: 'iphone' },
  { ext: 'heif', kind: 'image', label: 'HEIF Image', priority: 'iphone' },
  { ext: 'dng', kind: 'image', label: 'Digital Negative / Apple ProRAW', priority: 'raw' },
  { ext: 'raw', kind: 'image', label: 'Camera RAW', priority: 'raw' },
  { ext: 'cr2', kind: 'image', label: 'Canon RAW 2', priority: 'raw' },
  { ext: 'cr3', kind: 'image', label: 'Canon RAW 3', priority: 'raw' },
  { ext: 'nef', kind: 'image', label: 'Nikon RAW', priority: 'raw' },
  { ext: 'arw', kind: 'image', label: 'Sony Alpha RAW', priority: 'raw' },
  { ext: 'raf', kind: 'image', label: 'Fujifilm RAW', priority: 'raw' },
  { ext: 'orf', kind: 'image', label: 'Olympus RAW', priority: 'raw' },
  { ext: 'rw2', kind: 'image', label: 'Panasonic RAW', priority: 'raw' },
  { ext: 'jxl', kind: 'image', label: 'JPEG XL', priority: 'hdr' },
  { ext: 'avif', kind: 'image', label: 'AV1 Image File', priority: 'hdr' },
  { ext: 'tiff', kind: 'image', label: 'TIFF Image', priority: 'lossless' },
  { ext: 'tif', kind: 'image', label: 'TIFF Image', priority: 'lossless' },
  { ext: 'psd', kind: 'image', label: 'Adobe Photoshop Document', priority: 'standard' },
  { ext: 'jpg', kind: 'image', label: 'JPEG Image', priority: 'iphone' },
  { ext: 'jpeg', kind: 'image', label: 'JPEG Image', priority: 'iphone' },
  { ext: 'png', kind: 'image', label: 'Portable Network Graphics', priority: 'iphone' },
  { ext: 'webp', kind: 'image', label: 'WebP Image', priority: 'standard' },
  { ext: 'gif', kind: 'image', label: 'GIF Animated Image', priority: 'standard' },
  { ext: 'bmp', kind: 'image', label: 'Windows Bitmap', priority: 'standard' },
  { ext: 'ico', kind: 'image', label: 'Windows Icon', priority: 'standard' },
  { ext: 'svg', kind: 'image', label: 'Scalable Vector Graphics', priority: 'standard' },
  // Audio
  { ext: 'flac', kind: 'audio', label: 'FLAC Lossless', priority: 'lossless' },
  { ext: 'alac', kind: 'audio', label: 'Apple Lossless', priority: 'lossless' },
  { ext: 'wav', kind: 'audio', label: 'Waveform Audio', priority: 'lossless' },
  { ext: 'aiff', kind: 'audio', label: 'Apple AIFF', priority: 'lossless' },
  { ext: 'm4a', kind: 'audio', label: 'MPEG-4 Audio (AAC/ALAC)', priority: 'iphone' },
  { ext: 'aac', kind: 'audio', label: 'Advanced Audio Coding', priority: 'iphone' },
  { ext: 'mp3', kind: 'audio', label: 'MP3 Audio', priority: 'standard' },
  { ext: 'opus', kind: 'audio', label: 'Opus Audio', priority: 'standard' },
  { ext: 'ogg', kind: 'audio', label: 'Ogg Vorbis', priority: 'standard' },
  { ext: 'wma', kind: 'audio', label: 'Windows Media Audio', priority: 'standard' },
  { ext: 'ac3', kind: 'audio', label: 'Dolby Digital (AC-3)', priority: 'standard' },
  { ext: 'dts', kind: 'audio', label: 'DTS Surround Audio', priority: 'standard' },
  { ext: 'amr', kind: 'audio', label: 'AMR Voice Audio', priority: 'standard' },
];
