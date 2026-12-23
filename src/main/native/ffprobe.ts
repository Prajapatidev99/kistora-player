import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  classifyByExtension,
  getExtension,
  HEIF_SET,
  IMAGE_SET,
  RAW_SET,
} from '../../shared/formats';
import type {
  AppSettings,
  AudioStreamInfo,
  MediaInfo,
  SubtitleStreamInfo,
  VideoStreamInfo,
} from '../../shared/types';
import { validateLocalPath } from '../security';
import { resolveEngines } from './engine-resolver';

const execFileAsync = promisify(execFile);

function parseFraction(raw?: string): number | undefined {
  if (!raw || raw === '0/0' || raw === 'N/A') return undefined;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num)) return num / den;
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function inferBitDepth(pixFmt?: string, bitsPerRawSample?: string): number | undefined {
  if (bitsPerRawSample) {
    const parsed = Number(bitsPerRawSample);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 32) return parsed;
  }
  if (!pixFmt) return undefined;
  const m = pixFmt.match(/(?:p|le|be)(10|12|14|16)/i);
  if (m) return Number(m[1]);
  if (pixFmt.includes('10')) return 10;
  if (pixFmt.includes('12')) return 12;
  if (pixFmt.includes('16')) return 16;
  return 8;
}

function detectDeviceHint(tags: Record<string, string>, ext: string, formatName?: string): string | undefined {
  const joined = Object.entries(tags)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
    .toLowerCase();

  if (joined.includes('iphone')) return 'Apple iPhone';
  if (joined.includes('ipad')) return 'Apple iPad';
  if (joined.includes('com.apple.quicktime')) return 'Apple Device (QuickTime)';
  if (joined.includes('apple')) return 'Apple Device';
  if (joined.includes('canon')) return 'Canon Camera';
  if (joined.includes('nikon')) return 'Nikon Camera';
  if (joined.includes('sony')) return 'Sony Camera';
  if (joined.includes('fujifilm')) return 'Fujifilm Camera';
  if (joined.includes('panasonic') || joined.includes('lumix')) return 'Panasonic Camera';
  if (joined.includes('olympus') || joined.includes('om system')) return 'Olympus / OM System';
  if (joined.includes('samsung')) return 'Samsung Galaxy / Device';
  if (joined.includes('pixel') || joined.includes('google')) return 'Google Pixel / Android';
  if (joined.includes('android')) return 'Android Device';
  if (joined.includes('dji')) return 'DJI Camera / Drone';
  if (joined.includes('gopro')) return 'GoPro Camera';
  if (ext === 'mov' && formatName?.includes('mov')) return 'QuickTime / macOS / iPhone';
  return undefined;
}

function detectContainerMatchesExtension(ext: string, formatName?: string): boolean {
  if (!formatName) return true;
  const fmts = formatName.toLowerCase().split(',').map((s) => s.trim());
  const e = ext.toLowerCase();
  if (['mp4', 'mov', 'm4v', '3gp', 'm4a', 'alac', 'heic', 'heif', 'avif'].some((x) => x === e)) {
    return fmts.some((f) => ['mov', 'mp4', 'm4a', '3gp', '3g2', 'mj2', 'heif', 'avif'].includes(f));
  }
  if (e === 'mkv') return fmts.includes('matroska') || fmts.includes('webm');
  if (e === 'webm') return fmts.includes('webm') || fmts.includes('matroska');
  if (e === 'avi' || e === 'divx') return fmts.includes('avi');
  if (e === 'wmv' || e === 'asf' || e === 'wma') return fmts.includes('asf');
  if (e === 'ts' || e === 'mts' || e === 'm2ts') return fmts.includes('mpegts');
  if (e === 'mpeg' || e === 'mpg' || e === 'vob') return fmts.some((f) => f.includes('mpeg'));
  if (e === 'ogv' || e === 'ogg' || e === 'opus') return fmts.includes('ogg');
  if (e === 'flv') return fmts.includes('flv');
  if (e === 'flac') return fmts.includes('flac');
  if (e === 'wav') return fmts.includes('wav');
  if (e === 'aiff' || e === 'aif') return fmts.includes('aiff');
  if (e === 'mp3') return fmts.includes('mp3');
  if (e === 'aac') return fmts.includes('aac') || fmts.includes('mov') || fmts.includes('mp4');
  if (e === 'ac3') return fmts.includes('ac3') || fmts.includes('eac3');
  if (e === 'dts') return fmts.includes('dts');
  if (e === 'amr') return fmts.includes('amr');
  return true;
}

function selectBestVideoDecoder(codec: string, bitDepth: number | undefined, isHDR: boolean, settings?: Partial<AppSettings>): string {
  const hw = settings?.hwdec || 'auto-safe';
  if (hw === 'no') return `libmpv / FFmpeg software (${codec.toUpperCase()})`;
  const c = codec.toLowerCase();
  const hwEligible = ['h264', 'hevc', 'h265', 'av1', 'vp9', 'vp8', 'mpeg2video', 'wmv3', 'vc1'].includes(c);
  if (hwEligible) {
    const label = hw === 'd3d11va' ? 'D3D11VA HW' : hw === 'nvdec' ? 'NVDEC HW' : 'HW Auto (D3D11VA/DXVA2)';
    const hdrNote = isHDR ? ' + HDR gpu-next' : '';
    const depthNote = bitDepth && bitDepth > 8 ? ` ${bitDepth}-bit` : '';
    return `mpv (${label}${depthNote}${hdrNote}, SW fallback)`;
  }
  return `mpv / FFmpeg software (${codec.toUpperCase()})`;
}

async function probeImageWithMagick(
  magickPath: string,
  filePath: string
): Promise<{
  width: number;
  height: number;
  format: string;
  colorSpace?: string;
  bitDepth?: number;
  hasAlpha?: boolean;
  frameCount?: number;
  orientation?: number;
  exif: Record<string, string>;
  isAppleProRAW?: boolean;
} | null> {
  try {
    // Use bounded identify on frame [0] + frame count to avoid decoding huge multi-page RAW stacks into RAM
    const fmt = '%w|%h|%m|%[colorspace]|%z|%A|%n|%[EXIF:Orientation]';
    const { stdout } = await execFileAsync(magickPath, ['identify', '-quiet', '-format', fmt, `${filePath}[0]`], {
      timeout: 12000,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
    });
    const line = stdout.trim().split(/\r?\n/)[0] || '';
    const [wStr, hStr, format, colorSpace, depthStr, alphaStr, countStr, orientStr] = line.split('|');

    const exif: Record<string, string> = {};
    try {
      const { stdout: exifOut } = await execFileAsync(
        magickPath,
        ['identify', '-quiet', '-format', '%[EXIF:*]%[dng:*]', `${filePath}[0]`],
        {
          timeout: 10000,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024,
        }
      );
      for (const rawLine of exifOut.split(/\r?\n/)) {
        const eq = rawLine.indexOf('=');
        if (eq > 0) {
          const k = rawLine.slice(0, eq).replace(/^(exif|dng):/i, '').trim();
          const v = rawLine.slice(eq + 1).trim();
          if (k && v && v.length < 300) {
            exif[k] = v;
          }
        }
      }
    } catch {
      // EXIF extraction is best-effort
    }

    const joined = Object.values(exif).join(' ').toLowerCase();
    const isAppleProRAW =
      joined.includes('apple') && (getExtension(filePath) === 'dng' || joined.includes('proraw'));

    return {
      width: Number(wStr) || 0,
      height: Number(hStr) || 0,
      format: format || getExtension(filePath).toUpperCase(),
      colorSpace: colorSpace || undefined,
      bitDepth: Number(depthStr) || undefined,
      hasAlpha: alphaStr?.toLowerCase() === 'blend' || alphaStr?.toLowerCase() === 'true',
      frameCount: Number(countStr) || 1,
      orientation: Number(orientStr) || undefined,
      exif,
      isAppleProRAW,
    };
  } catch {
    return null;
  }
}

export async function probeMediaFile(
  inputPath: string,
  settings?: Partial<AppSettings>
): Promise<MediaInfo> {
  const filePath = validateLocalPath(inputPath, { mustExist: true, mustBeFile: true });
  const stat = await fs.promises.stat(filePath);
  const ext = getExtension(filePath);
  const fileName = path.basename(filePath);
  const extKind = classifyByExtension(filePath);

  const info: MediaInfo = {
    filePath,
    fileName,
    extension: ext,
    detectedKind: extKind,
    extensionMatchesContainer: true,
    fileSize: stat.size,
    modifiedAt: stat.mtimeMs,
    videoStreams: [],
    audioStreams: [],
    subtitleStreams: [],
    tags: {},
    selectedDecoder: 'auto',
    hasEmbeddedCoverArt: false,
  };

  const engines = await resolveEngines(settings);

  // Special fast path for pure vector SVG
  if (ext === 'svg') {
    info.detectedKind = 'image';
    info.selectedDecoder = 'Vector SVG Renderer';
    info.imageMeta = {
      width: 0,
      height: 0,
      format: 'SVG',
      isRAW: false,
      isHEIF: false,
      exif: {},
      decoderUsed: 'Chromium Vector SVG (lossless)',
    };
    return info;
  }

  // For RAW / HEIF / TIFF / JXL / PSD / standard images, inspect with ImageMagick first (EXIF + RAW tags)
  const isImageByExt = IMAGE_SET.has(ext) || HEIF_SET.has(ext);
  if (isImageByExt && engines.magick.available && engines.magick.path) {
    const imgInfo = await probeImageWithMagick(engines.magick.path, filePath);
    if (imgInfo && imgInfo.width > 0 && imgInfo.height > 0) {
      info.detectedKind = 'image';
      info.isAppleProRAW = imgInfo.isAppleProRAW;
      const isRAW = RAW_SET.has(ext);
      const isHEIF = HEIF_SET.has(ext);
      const decoderLabel = isRAW
        ? 'ImageMagick Q16-HDRI / LibRaw Pipeline'
        : isHEIF
          ? 'ImageMagick Q16-HDRI / libheif'
          : `ImageMagick Q16-HDRI (${imgInfo.format})`;
      info.selectedDecoder = decoderLabel;
      info.containerFormat = imgInfo.format.toLowerCase();
      info.containerLongName = imgInfo.format;
      info.tags = { ...imgInfo.exif };
      info.deviceHint = detectDeviceHint(imgInfo.exif, ext, imgInfo.format);
      info.imageMeta = {
        width: imgInfo.width,
        height: imgInfo.height,
        format: imgInfo.format,
        colorSpace: imgInfo.colorSpace,
        bitDepth: imgInfo.bitDepth,
        hasAlpha: imgInfo.hasAlpha,
        isRAW,
        isHEIF,
        frameCount: imgInfo.frameCount,
        orientation: imgInfo.orientation,
        exif: imgInfo.exif,
        decoderUsed: decoderLabel,
      };
      return info;
    }
  }

  // Use FFprobe for smart container/codec inspection (works on all video/audio AND HEIC/AVIF/JXL/PNG/JPG fallback)
  if (!engines.ffprobe.available || !engines.ffprobe.path) {
    info.probeError = 'FFprobe is not available. Install FFmpeg to enable full container and codec inspection.';
    info.selectedDecoder = isImageByExt ? 'Image Fallback' : 'mpv direct';
    return info;
  }

  try {
    const { stdout } = await execFileAsync(
      engines.ffprobe.path,
      [
        '-v', 'error',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        '-show_chapters',
        filePath,
      ],
      {
        timeout: 15000,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
      }
    );

    const parsed = JSON.parse(stdout) as {
      format?: {
        format_name?: string;
        format_long_name?: string;
        duration?: string;
        bit_rate?: string;
        tags?: Record<string, string>;
      };
      streams?: Array<Record<string, unknown>>;
    };

    const fmt = parsed.format || {};
    const fmtTags = (fmt.tags || {}) as Record<string, string>;
    info.containerFormat = fmt.format_name;
    info.containerLongName = fmt.format_long_name;
    info.duration = fmt.duration ? Number(fmt.duration) : undefined;
    info.bitrate = fmt.bit_rate ? Number(fmt.bit_rate) : undefined;
    info.creationTime = fmtTags.creation_time || fmtTags['com.apple.quicktime.creationdate'];
    info.tags = { ...fmtTags };
    info.extensionMatchesContainer = detectContainerMatchesExtension(ext, fmt.format_name);

    const streams = parsed.streams || [];
    for (const s of streams) {
      const codecType = String(s.codec_type || '');
      const codecName = String(s.codec_name || 'unknown');
      const disp = (s.disposition || {}) as Record<string, number>;
      const tags = (s.tags || {}) as Record<string, string>;

      if (codecType === 'video') {
        const isCoverArt = disp.attached_pic === 1;
        if (isCoverArt) info.hasEmbeddedCoverArt = true;

        const pixFmt = s.pix_fmt ? String(s.pix_fmt) : undefined;
        const bitDepth = inferBitDepth(pixFmt, s.bits_per_raw_sample ? String(s.bits_per_raw_sample) : undefined);
        const avgFpsRaw = s.avg_frame_rate ? String(s.avg_frame_rate) : undefined;
        const rFpsRaw = s.r_frame_rate ? String(s.r_frame_rate) : undefined;
        const avgFps = parseFraction(avgFpsRaw);
        const rFps = parseFraction(rFpsRaw);
        const isVFR = Boolean(avgFps && rFps && Math.abs(avgFps - rFps) / Math.max(avgFps, rFps) > 0.03);

        const colorTransfer = s.color_transfer ? String(s.color_transfer) : undefined;
        const colorPrimaries = s.color_primaries ? String(s.color_primaries) : undefined;
        const colorSpace = s.color_space ? String(s.color_space) : undefined;
        const colorRange = s.color_range ? String(s.color_range) : undefined;

        let rotation: number | undefined;
        let dolbyVision: VideoStreamInfo['dolbyVision'];
        const hdrMetadata: VideoStreamInfo['hdrMetadata'] = {};

        const sideDataList = Array.isArray(s.side_data_list)
          ? (s.side_data_list as Array<Record<string, unknown>>)
          : [];
        for (const sd of sideDataList) {
          const sdType = String(sd.side_data_type || '').toLowerCase();
          if (sdType.includes('displaymatrix') && typeof sd.rotation === 'number') {
            rotation = Math.round(sd.rotation);
          }
          if (sdType.includes('dovi')) {
            dolbyVision = {
              profile: Number(sd.dv_profile ?? 0),
              level: sd.dv_level != null ? Number(sd.dv_level) : undefined,
              compatibilityId:
                sd.dv_bl_signal_compatibility_id != null
                  ? Number(sd.dv_bl_signal_compatibility_id)
                  : undefined,
            };
          }
          if (sdType.includes('content light level')) {
            if (sd.max_content != null) hdrMetadata.maxCLL = Number(sd.max_content);
            if (sd.max_average != null) hdrMetadata.maxFALL = Number(sd.max_average);
          }
          if (sdType.includes('mastering display')) {
            hdrMetadata.masteringDisplay = [
              sd.min_luminance ? `min ${sd.min_luminance}` : '',
              sd.max_luminance ? `max ${sd.max_luminance}` : '',
            ]
              .filter(Boolean)
              .join(' / ');
          }
        }
        if (rotation == null && tags.rotate) {
          rotation = Number(tags.rotate);
        }

        const isPQ = colorTransfer === 'smpte2084';
        const isHLG = colorTransfer === 'arib-std-b67';
        const isBT2020 = colorPrimaries === 'bt2020';
        const hasHDR10Plus = sideDataList.some((sd) =>
          String(sd.side_data_type || '').toLowerCase().includes('hdr10+') ||
          String(sd.side_data_type || '').toLowerCase().includes('dynamic hdr')
        );

        let hdrFormat: string | undefined;
        if (dolbyVision) {
          const compat = dolbyVision.compatibilityId != null ? `.${dolbyVision.compatibilityId}` : '';
          hdrFormat = `Dolby Vision Profile ${dolbyVision.profile}${compat}`;
        } else if (hasHDR10Plus) {
          hdrFormat = 'HDR10+';
        } else if (isPQ) {
          hdrFormat = 'HDR10';
        } else if (isHLG) {
          hdrFormat = 'HLG HDR';
        } else if (isBT2020 && (bitDepth ?? 8) >= 10) {
          hdrFormat = 'BT.2020 10-bit';
        }

        const isHDR = Boolean(dolbyVision || hasHDR10Plus || isPQ || isHLG);

        info.videoStreams.push({
          index: Number(s.index ?? info.videoStreams.length),
          codecName,
          codecLongName: s.codec_long_name ? String(s.codec_long_name) : undefined,
          profile: s.profile ? String(s.profile) : undefined,
          level: s.level != null ? Number(s.level) : undefined,
          width: Number(s.width ?? 0),
          height: Number(s.height ?? 0),
          codedWidth: s.coded_width != null ? Number(s.coded_width) : undefined,
          codedHeight: s.coded_height != null ? Number(s.coded_height) : undefined,
          pixelFormat: pixFmt,
          bitDepth,
          frameRate: avgFps || rFps,
          avgFrameRateRaw: avgFpsRaw,
          rFrameRateRaw: rFpsRaw,
          isVFR,
          bitrate: s.bit_rate ? Number(s.bit_rate) : undefined,
          colorSpace,
          colorRange,
          colorTransfer,
          colorPrimaries,
          rotation,
          isHDR,
          hdrFormat,
          dolbyVision,
          hdrMetadata:
            hdrMetadata.maxCLL || hdrMetadata.maxFALL || hdrMetadata.masteringDisplay
              ? hdrMetadata
              : undefined,
          isDefault: disp.default === 1,
          language: tags.language,
          title: tags.title || tags.handler_name,
          isCoverArt,
        });

        // Merge stream tags gently for Apple device detection
        for (const [k, v] of Object.entries(tags)) {
          if (!info.tags[k]) info.tags[k] = v;
        }
      } else if (codecType === 'audio') {
        info.audioStreams.push({
          index: Number(s.index ?? info.audioStreams.length),
          codecName,
          codecLongName: s.codec_long_name ? String(s.codec_long_name) : undefined,
          profile: s.profile ? String(s.profile) : undefined,
          sampleRate: s.sample_rate ? Number(s.sample_rate) : undefined,
          channels: s.channels ? Number(s.channels) : undefined,
          channelLayout: s.channel_layout ? String(s.channel_layout) : undefined,
          bitDepth:
            s.bits_per_sample && Number(s.bits_per_sample) > 0
              ? Number(s.bits_per_sample)
              : s.bits_per_raw_sample && Number(s.bits_per_raw_sample) > 0
                ? Number(s.bits_per_raw_sample)
                : undefined,
          bitrate: s.bit_rate ? Number(s.bit_rate) : undefined,
          language: tags.language,
          title: tags.title || tags.handler_name,
          isDefault: disp.default === 1,
        });
      } else if (codecType === 'subtitle') {
        info.subtitleStreams.push({
          index: Number(s.index ?? info.subtitleStreams.length),
          codecName,
          codecLongName: s.codec_long_name ? String(s.codec_long_name) : undefined,
          language: tags.language,
          title: tags.title,
          isDefault: disp.default === 1,
          isForced: disp.forced === 1,
        });
      }
    }

    const realVideoStreams = info.videoStreams.filter((v) => !v.isCoverArt);
    info.primaryVideo = realVideoStreams[0];
    info.primaryAudio = info.audioStreams[0];

    // Smart kind determination (never blindly trust file extension!)
    const isSingleImageCodec =
      realVideoStreams.length === 1 &&
      ['mjpeg', 'png', 'webp', 'bmp', 'tiff', 'gif', 'jxl', 'heic', 'avif'].includes(
        realVideoStreams[0].codecName.toLowerCase()
      ) &&
      (!info.duration || info.duration < 0.2) &&
      info.audioStreams.length === 0;

    if (isImageByExt && (realVideoStreams.length === 0 || isSingleImageCodec || ext !== 'gif')) {
      info.detectedKind = 'image';
      if (realVideoStreams[0]) {
        info.imageMeta = {
          width: realVideoStreams[0].width,
          height: realVideoStreams[0].height,
          format: realVideoStreams[0].codecName.toUpperCase(),
          colorSpace: realVideoStreams[0].colorSpace,
          bitDepth: realVideoStreams[0].bitDepth,
          isRAW: RAW_SET.has(ext),
          isHEIF: HEIF_SET.has(ext),
          exif: info.tags,
          decoderUsed: engines.magick.available ? 'ImageMagick Q16-HDRI' : 'FFmpeg Image Pipe',
        };
      }
    } else if (realVideoStreams.length > 0 && !isSingleImageCodec) {
      info.detectedKind = 'video';
    } else if (info.audioStreams.length > 0) {
      info.detectedKind = 'audio';
    } else if (isSingleImageCodec) {
      info.detectedKind = 'image';
    }

    // Apple & camera smart metadata hints
    info.deviceHint = detectDeviceHint(info.tags, ext, info.containerFormat);
    if (info.primaryVideo) {
      const fps = info.primaryVideo.frameRate || 0;
      if (fps >= 100) info.isSlowMotion = true;
      if (info.tags['com.apple.quicktime.content.identifier'] && (info.duration ?? 0) <= 5) {
        info.isLivePhotoVideo = true;
      }
      if (
        info.tags['com.apple.quicktime.cinematic-video'] ||
        info.tags['cinematic'] ||
        Object.keys(info.tags).some((k) => k.toLowerCase().includes('cinematic'))
      ) {
        info.isCinematic = true;
      }
    }

    if (info.detectedKind === 'video' && info.primaryVideo) {
      info.selectedDecoder = selectBestVideoDecoder(
        info.primaryVideo.codecName,
        info.primaryVideo.bitDepth,
        info.primaryVideo.isHDR,
        settings
      );
      if (info.primaryVideo.codecName === 'unknown') {
        info.unsupportedCodecWarning =
          'Video codec could not be identified by FFprobe. Direct playback may fail if the codec is proprietary or unsupported.';
      }
    } else if (info.detectedKind === 'audio' && info.primaryAudio) {
      info.selectedDecoder = `mpv / FFmpeg Audio (${info.primaryAudio.codecName.toUpperCase()})`;
    } else if (info.detectedKind === 'image') {
      info.selectedDecoder = info.imageMeta?.decoderUsed || 'ImageMagick Q16-HDRI';
    }
  } catch (err) {
    info.probeError = err instanceof Error ? err.message : String(err);
    info.selectedDecoder = isImageByExt ? 'ImageMagick / Browser Fallback' : 'mpv direct';
  }

  return info;
}
