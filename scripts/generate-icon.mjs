import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const buildDir = path.resolve('build');
fs.mkdirSync(buildDir, { recursive: true });

const svgPath = path.join(buildDir, 'icon.svg');
const pngPath = path.join(buildDir, 'icon.png');
const icoPath = path.join(buildDir, 'icon.ico');

// Clean, razor-sharp Kistora geometric prism-K logo on pure obsidian black
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#181b22"/>
      <stop offset="50%" stop-color="#08090c"/>
      <stop offset="100%" stop-color="#000000"/>
    </linearGradient>
    <linearGradient id="stem" x1="16" y1="12" x2="25" y2="52" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#d4d8e0"/>
    </linearGradient>
    <linearGradient id="top" x1="27" y1="32" x2="48" y2="12" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#bae6fd"/>
      <stop offset="55%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e0f2fe"/>
    </linearGradient>
    <linearGradient id="bot" x1="27" y1="32" x2="48" y2="52" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="55%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#a78bfa"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#bg)"/>
  <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="14.25" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.5"/>
  <rect x="16.5" y="13.5" width="8.5" height="37" rx="3.2" fill="url(#stem)"/>
  <path d="M27.8 30.8L41.8 14.9C42.5 14.0 43.6 13.5 44.7 13.5H46.5C47.7 13.5 48.3 14.9 47.5 15.8L34.3 31.2L27.8 30.8Z" fill="url(#top)"/>
  <path d="M27.8 32.1L34.3 31.2L47.5 48.2C48.3 49.2 47.6 50.5 46.4 50.5H44.3C43.2 50.5 42.1 50.0 41.5 49.1L27.8 32.1Z" fill="url(#bot)"/>
</svg>`;

fs.writeFileSync(svgPath, svg, 'utf8');

const magick = 'C:\\Program Files\\ImageMagick-7.1.2-Q16-HDRI\\magick.exe';
if (fs.existsSync(magick)) {
  execFileSync(magick, ['-background', 'none', svgPath, '-resize', '512x512', pngPath], { stdio: 'inherit' });
  execFileSync(
    magick,
    ['-background', 'none', svgPath, '-define', 'icon:auto-resize=256,128,64,48,32,16', icoPath],
    { stdio: 'inherit' }
  );
  console.log('Generated clean Kistora prism-K build/icon.{svg,png,ico}');
}
