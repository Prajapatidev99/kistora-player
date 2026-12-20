import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import {
  getExtension,
  getMimeFromExtension,
  HEIF_SET,
  isBrowserNativeImage,
  RAW_SET,
} from '../../shared/formats';
import type { AppSettings, DecodedImagePayload } from '../../shared/types';
import { validateLocalPath } from '../security';
import { resolveEngines } from './engine-resolver';
import { probeMediaFile } from './ffprobe';

const execFileAsync = promisify(execFile);

/**
 * Decodes images directly IN MEMORY to a lossless display buffer (PNG / original bytes)
 * without EVER modifying, compressing, or creating converted copies alongside the original file.
 *
 * Priority pipeline:
 * - Browser-native formats (JPG/PNG/WebP/GIF/BMP/ICO/SVG/AVIF): read original bytes directly into memory
 * - HEIC / HEIF: ImageMagick Q16-HDRI (libheif delegate) -> stdout PNG buffer; FFmpeg fallback
 * - Apple ProRAW / DNG / CR2 / CR3 / NEF / ARW / RAF / ORF / RW2: ImageMagick Q16-HDRI (LibRaw) -> stdout PNG buffer
 * - TIFF / TIF / JXL / PSD: ImageMagick Q16-HDRI -> stdout PNG buffer
 */
export async function decodeImageInMemory(
  inputPath: string,
  options: { maxDimension?: number; autoBright?: boolean } = {},
  settings?: Partial<AppSettings>
): Promise<DecodedImagePayload> {
  const start = Date.now();
  const filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
  const ext = getExtension(filePath);
  const isRAW = RAW_SET.has(ext);
  const isHEIF = HEIF_SET.has(ext);
  const stat = await fs.promises.stat(filePath);

  const info = await probeMediaFile(filePath, settings);
  const exif = info.imageMeta?.exif || {};
  const width = info.imageMeta?.width || 0;
  const height = info.imageMeta?.height || 0;
  const colorSpace = info.imageMeta?.colorSpace;
  const bitDepth = info.imageMeta?.bitDepth;
  const frameCount = info.imageMeta?.frameCount;

  // 1. Direct lossless stream for formats natively decoded at full quality by Chromium
  //    (Avoid copying huge >80MB files into base64 if we can handle them safely)
  if (isBrowserNativeImage(filePath) && stat.size < 60 * 1024 * 1024) {
    const mime = getMimeFromExtension(ext);
    const bytes = await fs.promises.readFile(filePath);
    return {
      filePath,
      mime,
      dataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
      width,
      height,
      originalFormat: info.imageMeta?.format || ext.toUpperCase(),
      decoderUsed: ext === 'svg' ? 'Direct Vector SVG' : `Direct Original Stream (${ext.toUpperCase()})`,
      colorSpace,
      bitDepth,
      isRAW: false,
      isHEIF: false,
      frameCount,
      exif,
      decodeTimeMs: Date.now() - start,
    };
  }

  const engines = await resolveEngines(settings);

  // 2. Native ImageMagick Q16-HDRI in-memory pipe (handles HEIC/HEIF via libheif, DNG/ProRAW/RAW via LibRaw, JXL, TIFF, PSD)
  if (engines.magick.available && engines.magick.path) {
    const args: string[] = [];

    // Use dng: prefix hints for RAW files for higher quality development (never touches source file!)
    const sourceSpec = isRAW ? `dng:${filePath}` : `${filePath}[0]`;
    if (isRAW) {
      args.push('-define', 'dng:use-camera-wb=true');
      args.push('-define', 'dng:use-camera-matrix=1');
      if (options.autoBright ?? settings?.rawAutoBright ?? true) {
        args.push('-auto-level');
      }
      if ((settings?.rawQuality || 'high') === 'balanced') {
        args.push('-define', 'dng:half-size=true');
      }
    }

    args.push('-quiet', sourceSpec, '-auto-orient');

    if (options.maxDimension && options.maxDimension > 0) {
      args.push('-resize', `${options.maxDimension}x${options.maxDimension}>`);
    }

    // Output lossless 8-bit sRGB PNG to stdout buffer for crisp display (original file untouched!)
    args.push('-strip'); // strips redundant profile copies inside the in-memory display buffer only
    args.push('png:-');

    try {
      const { stdout } = await execFileAsync(engines.magick.path, args, {
        encoding: 'buffer',
        maxBuffer: 128 * 1024 * 1024, // up to 128MB decoded display buffer
        timeout: 45000,
        windowsHide: true,
      });

      if (stdout && stdout.length > 100) {
        return {
          filePath,
          mime: 'image/png',
          dataUrl: `data:image/png;base64,${stdout.toString('base64')}`,
          width,
          height,
          originalFormat: info.imageMeta?.format || ext.toUpperCase(),
          decoderUsed: isRAW
            ? 'ImageMagick Q16-HDRI / LibRaw (in-memory)'
            : isHEIF
              ? 'ImageMagick Q16-HDRI / libheif (in-memory)'
              : 'ImageMagick Q16-HDRI (in-memory)',
          colorSpace,
          bitDepth,
          isRAW,
          isHEIF,
          rawPipeline: isRAW
            ? `LibRaw camera WB, matrix=1, ${(settings?.rawQuality || 'high') === 'high' ? 'full demosaic' : 'half-size fast'}`
            : undefined,
          frameCount,
          exif,
          decodeTimeMs: Date.now() - start,
        };
      }
    } catch (err) {
      // Fall through to FFmpeg fallback for HEIC/AVIF/TIFF/etc.
      const msg = err instanceof Error ? err.message : String(err);
      if (!engines.ffmpeg.available) {
        return {
          filePath,
          mime: '',
          dataUrl: '',
          width,
          height,
          originalFormat: ext.toUpperCase(),
          decoderUsed: 'ImageMagick Q16-HDRI',
          isRAW,
          isHEIF,
          exif,
          decodeTimeMs: Date.now() - start,
          error: `Failed to decode ${ext.toUpperCase()} image: ${msg}`,
        };
      }
    }
  }

  // 3. FFmpeg in-memory fallback (great for HEIC/HEIF/AVIF/TIFF/JXL/WebP when ImageMagick lacks a delegate)
  if (engines.ffmpeg.available && engines.ffmpeg.path) {
    try {
      const ffArgs: string[] = ['-v', 'error', '-i', filePath, '-frames:v', '1'];
      if (options.maxDimension && options.maxDimension > 0) {
        ffArgs.push('-vf', `scale='min(${options.maxDimension},iw)':-1`);
      }
      ffArgs.push('-f', 'image2pipe', '-vcodec', 'png', 'pipe:1');

      const { stdout } = await execFileAsync(engines.ffmpeg.path, ffArgs, {
        encoding: 'buffer',
        maxBuffer: 128 * 1024 * 1024,
        timeout: 30000,
        windowsHide: true,
      });

      if (stdout && stdout.length > 100) {
        return {
          filePath,
          mime: 'image/png',
          dataUrl: `data:image/png;base64,${stdout.toString('base64')}`,
          width,
          height,
          originalFormat: info.imageMeta?.format || ext.toUpperCase(),
          decoderUsed: isHEIF ? 'FFmpeg HEIF/HEVC Pipe (in-memory)' : 'FFmpeg Image Pipe (in-memory)',
          colorSpace,
          bitDepth,
          isRAW,
          isHEIF,
          frameCount,
          exif,
          decodeTimeMs: Date.now() - start,
        };
      }
    } catch (err) {
      return {
        filePath,
        mime: '',
        dataUrl: '',
        width,
        height,
        originalFormat: ext.toUpperCase(),
        decoderUsed: 'FFmpeg',
        isRAW,
        isHEIF,
        exif,
        decodeTimeMs: Date.now() - start,
        error: `Unsupported or unreadable image format (${ext.toUpperCase()}): ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    filePath,
    mime: '',
    dataUrl: '',
    width,
    height,
    originalFormat: ext.toUpperCase(),
    decoderUsed: 'none',
    isRAW,
    isHEIF,
    exif,
    decodeTimeMs: Date.now() - start,
    error: `No native decoder available for .${ext} images. Install ImageMagick Q16-HDRI or FFmpeg.`,
  };
}

/**
 * Extracts embedded album artwork from an audio file directly into memory (never modifies source).
 */
export async function extractAudioArtwork(
  inputPath: string,
  settings?: Partial<AppSettings>
): Promise<string | null> {
  const filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
  const engines = await resolveEngines(settings);
  if (!engines.ffmpeg.available || !engines.ffmpeg.path) return null;

  try {
    const { stdout } = await execFileAsync(
      engines.ffmpeg.path,
      ['-v', 'error', '-i', filePath, '-an', '-vcodec', 'mjpeg', '-frames:v', '1', '-f', 'image2pipe', 'pipe:1'],
      {
        encoding: 'buffer',
        maxBuffer: 16 * 1024 * 1024,
        timeout: 8000,
        windowsHide: true,
      }
    );
    if (stdout && stdout.length > 200) {
      return `data:image/jpeg;base64,${stdout.toString('base64')}`;
    }
    return null;
  } catch {
    return null;
  }
}
