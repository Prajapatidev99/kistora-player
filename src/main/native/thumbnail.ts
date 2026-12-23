import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { classifyByExtension, getExtension, HEIF_SET, RAW_SET } from '../../shared/formats';
import type { AppSettings } from '../../shared/types';
import { validateLocalPath } from '../security';
import { resolveEngines } from './engine-resolver';

const execFileAsync = promisify(execFile);

let thumbCacheDir = '';

export function initThumbnailCache(userDataPath: string): void {
  thumbCacheDir = path.join(userDataPath, 'cache', 'thumbnails');
  fs.mkdirSync(thumbCacheDir, { recursive: true });
}

function getThumbKey(filePath: string, size: number, mtimeMs: number): string {
  return crypto
    .createHash('sha1')
    .update(`${filePath.toLowerCase()}|${size}|${Math.floor(mtimeMs)}`)
    .digest('hex');
}

export async function clearThumbnailCache(): Promise<{ clearedBytes: number }> {
  if (!thumbCacheDir || !fs.existsSync(thumbCacheDir)) return { clearedBytes: 0 };
  let total = 0;
  for (const name of await fs.promises.readdir(thumbCacheDir)) {
    const full = path.join(thumbCacheDir, name);
    try {
      const s = await fs.promises.stat(full);
      total += s.size;
      await fs.promises.unlink(full);
    } catch {
      // ignore
    }
  }
  return { clearedBytes: total };
}

export async function enforceThumbnailCacheLimit(maxMB: number): Promise<void> {
  if (!thumbCacheDir || !fs.existsSync(thumbCacheDir)) return;
  const maxBytes = Math.max(20, maxMB || 250) * 1024 * 1024;
  try {
    const names = await fs.promises.readdir(thumbCacheDir);
    const entries: Array<{ full: string; size: number; mtimeMs: number }> = [];
    let total = 0;
    for (const name of names) {
      const full = path.join(thumbCacheDir, name);
      try {
        const s = await fs.promises.stat(full);
        entries.push({ full, size: s.size, mtimeMs: s.mtimeMs });
        total += s.size;
      } catch {
        // ignore
      }
    }
    if (total <= maxBytes) return;
    // Evict oldest thumbnails first (LRU)
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const e of entries) {
      if (total <= maxBytes * 0.8) break;
      try {
        await fs.promises.unlink(e.full);
        total -= e.size;
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Generates small preview thumbnails inside the app's private cache directory (`userData/cache/thumbnails`).
 * Original media files are strictly opened read-only and never modified or accompanied by sidecar copies.
 */
export async function generateThumbnail(
  inputPath: string,
  settings?: Partial<AppSettings>
): Promise<string | null> {
  if (settings?.incognitoMode) return null;
  if (settings?.thumbnailCacheEnabled === false) return null;
  if (!thumbCacheDir) return null;

  let filePath: string;
  try {
    filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
  } catch {
    return null;
  }

  const stat = await fs.promises.stat(filePath);
  const key = getThumbKey(filePath, stat.size, stat.mtimeMs);
  const outPath = path.join(thumbCacheDir, `${key}.jpg`);

  if (fs.existsSync(outPath)) {
    const data = await fs.promises.readFile(outPath);
    return `data:image/jpeg;base64,${data.toString('base64')}`;
  }

  const kind = classifyByExtension(filePath);
  const ext = getExtension(filePath);
  const engines = await resolveEngines(settings);

  try {
    if (kind === 'video' && engines.ffmpeg.available && engines.ffmpeg.path) {
      // Seek to ~10% or 1s without decoding entire video
      await execFileAsync(
        engines.ffmpeg.path,
        [
          '-v', 'error',
          '-ss', '00:00:01',
          '-i', filePath,
          '-frames:v', '1',
          '-vf', 'scale=420:-2:force_original_aspect_ratio=decrease',
          '-q:v', '5',
          '-y',
          outPath,
        ],
        { timeout: 12000, windowsHide: true }
      );
      if (!fs.existsSync(outPath)) {
        // Retry at frame 0 for very short videos (<1s)
        await execFileAsync(
          engines.ffmpeg.path,
          [
            '-v', 'error',
            '-i', filePath,
            '-frames:v', '1',
            '-vf', 'scale=420:-2:force_original_aspect_ratio=decrease',
            '-q:v', '5',
            '-y',
            outPath,
          ],
          { timeout: 12000, windowsHide: true }
        );
      }
    } else if (kind === 'image') {
      if (engines.magick.available && engines.magick.path) {
        const spec = RAW_SET.has(ext) ? `dng:${filePath}` : `${filePath}[0]`;
        const args = ['-quiet'];
        if (RAW_SET.has(ext)) {
          args.push('-define', 'dng:half-size=true', '-define', 'dng:use-camera-wb=true');
        }
        args.push(spec, '-auto-orient', '-thumbnail', '420x320>', '-quality', '82', outPath);
        await execFileAsync(engines.magick.path, args, { timeout: 20000, windowsHide: true });
      } else if (engines.ffmpeg.available && engines.ffmpeg.path && (HEIF_SET.has(ext) || !RAW_SET.has(ext))) {
        await execFileAsync(
          engines.ffmpeg.path,
          ['-v', 'error', '-i', filePath, '-frames:v', '1', '-vf', 'scale=420:-2', '-q:v', '5', '-y', outPath],
          { timeout: 12000, windowsHide: true }
        );
      }
    } else if (kind === 'audio' && engines.ffmpeg.available && engines.ffmpeg.path) {
      await execFileAsync(
        engines.ffmpeg.path,
        [
          '-v', 'error',
          '-i', filePath,
          '-an',
          '-vcodec', 'mjpeg',
          '-frames:v', '1',
          '-vf', 'scale=360:-2',
          '-y',
          outPath,
        ],
        { timeout: 8000, windowsHide: true }
      );
    }
  } catch {
    return null;
  }

  if (fs.existsSync(outPath)) {
    const s = await fs.promises.stat(outPath);
    if (s.size > 100) {
      const data = await fs.promises.readFile(outPath);
      void enforceThumbnailCacheLimit(settings?.thumbnailCacheLimitMB ?? 250);
      return `data:image/jpeg;base64,${data.toString('base64')}`;
    }
    try {
      await fs.promises.unlink(outPath);
    } catch {
      // ignore
    }
  }

  return null;
}
