import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { resolveEngines } = require('../dist-electron/main/native/engine-resolver.js');
const { probeMediaFile } = require('../dist-electron/main/native/ffprobe.js');
const { decodeImageInMemory } = require('../dist-electron/main/native/image-decoder.js');
const { computeFileSha256 } = require('../dist-electron/main/native/hash.js');

const testDir = path.resolve('test-media');

async function main() {
  const engines = await resolveEngines();
  console.log('=== ENGINE CHECK ===');
  console.log(`mpv:     ${engines.mpv.available ? 'OK' : 'MISSING'} (${engines.mpv.path})`);
  console.log(`ffmpeg:  ${engines.ffmpeg.available ? 'OK' : 'MISSING'} (${engines.ffmpeg.path})`);
  console.log(`ffprobe: ${engines.ffprobe.available ? 'OK' : 'MISSING'} (${engines.ffprobe.path})`);
  console.log(`magick:  ${engines.magick.available ? 'OK' : 'MISSING'} (${engines.magick.path})`);
  console.log(`magick delegates include heic=${engines.magickDelegates.includes('heic')}, raw=${engines.magickDelegates.includes('raw')}, jxl=${engines.magickDelegates.includes('jxl')}, tiff=${engines.magickDelegates.includes('tiff')}`);

  const files = fs
    .readdirSync(testDir)
    .filter((f) => !f.endsWith('.srt'))
    .sort();

  const results = [];
  let failures = 0;

  console.log('\n=== DECODING & INTEGRITY VERIFICATION ===');
  for (const name of files) {
    const full = path.join(testDir, name);
    const hashBefore = await computeFileSha256(full);
    const info = await probeMediaFile(full);

    let decodeOk = false;
    let detail = '';

    if (info.detectedKind === 'image') {
      const dec = await decodeImageInMemory(full);
      decodeOk = Boolean(!dec.error && dec.dataUrl.startsWith('data:image/'));
      detail = decodeOk
        ? `${dec.originalFormat} ${dec.width}x${dec.height} via ${dec.decoderUsed} (${dec.decodeTimeMs}ms)`
        : `ERR: ${dec.error}`;
    } else if (info.detectedKind === 'video' || info.detectedKind === 'audio') {
      try {
        const mpvArgs = [
          '--no-config',
          info.detectedKind === 'video' ? '--vo=gpu-next' : '--vo=null',
          ...(info.detectedKind === 'video' ? ['--gpu-api=d3d11', '--hwdec=auto-safe', '--frames=3'] : ['--length=0.5']),
          '--ao=null',
          '--msg-level=all=error,cplayer=info',
          full,
        ];
        const mpvCom = engines.mpv.path.replace(/mpv\.exe$/i, 'mpv.com');
        const out = execFileSync(fs.existsSync(mpvCom) ? mpvCom : engines.mpv.path, mpvArgs, {
          timeout: 25000,
          windowsHide: true,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        if (info.detectedKind === 'video') {
          const hasVo = /VO:\s*\[gpu-next\]/i.test(out);
          decodeOk = hasVo;
          const pv = info.primaryVideo;
          const hdr = pv?.hdrFormat ? ` HDR=${pv.hdrFormat}` : '';
          const mismatch = !info.extensionMatchesContainer ? ' [MISMATCH-DETECTED]' : '';
          detail = `${hasVo ? 'VO=OK' : 'VO=MISSING!'} | ${info.containerFormat} / ${pv?.codecName} ${pv?.width}x${pv?.height} ${pv?.bitDepth}b ${pv?.frameRate?.toFixed(1)}fps${hdr}${mismatch}`;
        } else {
          decodeOk = true;
          const pa = info.primaryAudio;
          detail = `${info.containerFormat} / ${pa?.codecName} ${pa?.sampleRate}Hz ${pa?.channels}ch`;
        }
      } catch (err) {
        detail = `mpv ERR: ${err.message}`;
      }
    } else {
      detail = `Unknown kind`;
    }

    const hashAfter = await computeFileSha256(full);
    const hashUnchanged = hashBefore.sha256 === hashAfter.sha256;

    if (!decodeOk || !hashUnchanged) failures++;

    const status = decodeOk && hashUnchanged ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${name.padEnd(28)} | hash=${hashUnchanged ? 'OK' : 'CHANGED!'} | ${detail}`);
    results.push({ name, kind: info.detectedKind, status, hashUnchanged, detail });
  }

  console.log(`\nSummary: ${results.length - failures}/${results.length} passed, ${failures} failed.`);
  if (failures > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
