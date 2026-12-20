import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { resolveEngines } = require('../dist-electron/main/native/engine-resolver.js');

const outDir = path.resolve('test-media');
fs.mkdirSync(outDir, { recursive: true });

function run(exe, args, label) {
  process.stdout.write(`Generating ${label}... `);
  try {
    execFileSync(exe, args, { stdio: ['ignore', 'ignore', 'pipe'], timeout: 90000 });
    console.log('OK');
    return true;
  } catch (err) {
    console.log('SKIP/FAIL:', String(err.stderr || err.message).slice(0, 180));
    return false;
  }
}

async function main() {
  const engines = await resolveEngines();
  if (!engines.ffmpeg.available) throw new Error('FFmpeg not found');
  if (!engines.magick.available) throw new Error('ImageMagick not found');

  const ff = engines.ffmpeg.path;
  const magick = engines.magick.path;

  // --- VIDEOS ---
  // 1. iPhone HEVC 10-bit MOV (60fps + QuickTime metadata)
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=60:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
      '-c:v', 'libx265', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p10le',
      '-tag:v', 'hvc1',
      '-c:a', 'aac', '-b:a', '192k',
      '-metadata', 'com.apple.quicktime.make=Apple',
      '-metadata', 'com.apple.quicktime.model=iPhone 16 Pro',
      '-movflags', '+faststart',
      path.join(outDir, 'iphone_hevc_10bit_60fps.mov'),
    ],
    'iphone_hevc_10bit_60fps.mov'
  );

  // 2. iPhone H.264 MOV
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=523:duration=2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k',
      '-metadata', 'com.apple.quicktime.make=Apple',
      '-metadata', 'com.apple.quicktime.model=iPhone',
      path.join(outDir, 'iphone_h264_1080p.mov'),
    ],
    'iphone_h264_1080p.mov'
  );

  // 3. HDR10 10-bit BT.2020 PQ MKV
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=660:duration=2',
      '-c:v', 'libx265', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p10le',
      '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc',
      '-x265-params', 'hdr-opt=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:max-cll=1000,400',
      '-c:a', 'aac',
      path.join(outDir, 'hdr10_10bit_sample.mkv'),
    ],
    'hdr10_10bit_sample.mkv'
  );

  // 4. Standard MP4 H.264 + AAC
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'smptebars=size=1280x720:rate=30:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      path.join(outDir, 'mp4_h264_standard.mp4'),
    ],
    'mp4_h264_standard.mp4'
  );

  // 5. External SRT subtitle for testing
  fs.writeFileSync(
    path.join(outDir, 'mp4_h264_standard.srt'),
    '1\n00:00:00,100 --> 00:00:01,900\nKistora - Direct Native Decoding\n',
    'utf8'
  );

  // 6. MKV HEVC multi-audio-track
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=960x540:rate=24:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=880:duration=2',
      '-map', '0:v', '-map', '1:a', '-map', '2:a',
      '-c:v', 'libx265', '-preset', 'ultrafast',
      '-c:a', 'aac',
      '-metadata:s:a:0', 'language=eng', '-metadata:s:a:0', 'title=English 440Hz',
      '-metadata:s:a:1', 'language=spa', '-metadata:s:a:1', 'title=Spanish 880Hz',
      path.join(outDir, 'mkv_hevc_multitrack.mkv'),
    ],
    'mkv_hevc_multitrack.mkv'
  );

  // 7. AV1 MKV
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=392:duration=2',
      '-c:v', 'libsvtav1', '-preset', '10',
      '-c:a', 'libopus',
      path.join(outDir, 'av1_sample.mkv'),
    ],
    'av1_sample.mkv'
  );

  // 8. WebM VP9 + Opus
  run(
    ff,
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=500:duration=2',
      '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-deadline', 'realtime',
      '-c:a', 'libopus',
      path.join(outDir, 'webm_vp9_sample.webm'),
    ],
    'webm_vp9_sample.webm'
  );

  // 9. Smart detection mismatch test: MP4/H264 file renamed to .avi
  fs.copyFileSync(
    path.join(outDir, 'mp4_h264_standard.mp4'),
    path.join(outDir, 'mismatched_container.avi')
  );
  console.log('Generated mismatched_container.avi (MP4 payload in .avi extension)... OK');

  // 10. Apple ProRes 422 MOV
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'prores_ks', '-profile:v', '2', '-c:a', 'pcm_s16le', path.join(outDir, 'prores_sample.mov')], 'prores_sample.mov');

  // 11. Real AVI (MPEG-4 Part 2)
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'mpeg4', '-c:a', 'libmp3lame', path.join(outDir, 'sample_real_avi.avi')], 'sample_real_avi.avi');

  // 12. WMV (Windows Media Video / ASF)
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'wmv2', '-c:a', 'wmav2', path.join(outDir, 'sample_wmv.wmv')], 'sample_wmv.wmv');

  // 13. FLV
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'flv1', '-c:a', 'libmp3lame', '-ar', '44100', path.join(outDir, 'sample_flv.flv')], 'sample_flv.flv');

  // 14. MPEG-2 MPG
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'mpeg2video', '-c:a', 'mp2', path.join(outDir, 'sample_mpeg2.mpg')], 'sample_mpeg2.mpg');

  // 15. MPEG Transport Stream (.ts)
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', path.join(outDir, 'sample_ts.ts')], 'sample_ts.ts');

  // 16. Ogg Theora (.ogv)
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libtheora', '-q:v', '5', '-c:a', 'libvorbis', path.join(outDir, 'sample_ogv.ogv')], 'sample_ogv.ogv');

  // 17. 3GPP Mobile (.3gp)
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=352x288:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'h263', '-c:a', 'aac', path.join(outDir, 'sample_3gp.3gp')], 'sample_3gp.3gp');

  // 18. Apple M4V
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', path.join(outDir, 'sample_m4v.m4v')], 'sample_m4v.m4v');

  // --- IMAGES ---
  const basePng = path.join(outDir, 'sample_png.png');
  run(
    magick,
    ['-size', '1280x720', 'gradient:#0ea5e9-#6366f1', '-fill', 'white', '-pointsize', '48', '-gravity', 'center', '-annotate', '0', 'Kistora', basePng],
    'sample_png.png'
  );
  run(magick, [basePng, '-quality', '92', path.join(outDir, 'sample_jpeg.jpg')], 'sample_jpeg.jpg');
  // Note: ImageMagick's libheif HEIC delegate is read-only (r--), so a genuine HEIC file must come from a camera/iPhone
  // (we do NOT write a PNG mislabeled as .heic). AVIF uses the same libheif 1.23.7 delegate (rw+).
  run(magick, [basePng, '-quality', '90', path.join(outDir, 'sample_avif.avif')], 'sample_avif.avif');
  run(magick, [basePng, '-quality', '90', path.join(outDir, 'sample_jxl.jxl')], 'sample_jxl.jxl');
  run(magick, [basePng, '-depth', '16', path.join(outDir, 'sample_tiff_16bit.tif')], 'sample_tiff_16bit.tif');
  run(magick, [basePng, '-quality', '90', path.join(outDir, 'sample_webp.webp')], 'sample_webp.webp');
  run(magick, [basePng, path.join(outDir, 'sample_gif.gif')], 'sample_gif.gif');
  run(magick, [basePng, path.join(outDir, 'sample_bmp.bmp')], 'sample_bmp.bmp');

  // --- AUDIO ---
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-sample_fmt', 's32', '-ar', '48000', '-metadata', 'title=Lossless Test', '-metadata', 'artist=Kistora', path.join(outDir, 'sample_lossless.flac')], 'sample_lossless.flac');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=523:duration=2', '-c:a', 'alac', path.join(outDir, 'sample_alac.m4a')], 'sample_alac.m4a');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=659:duration=2', '-c:a', 'aac', '-b:a', '192k', path.join(outDir, 'sample_aac.aac')], 'sample_aac.aac');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2', '-c:a', 'libopus', path.join(outDir, 'sample_opus.opus')], 'sample_opus.opus');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=262:duration=2', path.join(outDir, 'sample_wav.wav')], 'sample_wav.wav');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=349:duration=2', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(outDir, 'sample_mp3.mp3')], 'sample_mp3.mp3');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=294:duration=2', '-c:a', 'ac3', path.join(outDir, 'sample_ac3.ac3')], 'sample_ac3.ac3');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=415:duration=1', '-c:a', 'libvorbis', path.join(outDir, 'sample_ogg.ogg')], 'sample_ogg.ogg');
  run(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=494:duration=1', '-c:a', 'pcm_s16be', path.join(outDir, 'sample_aiff.aiff')], 'sample_aiff.aiff');

  console.log('\nTest media suite created in:', outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
