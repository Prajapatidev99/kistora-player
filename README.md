# Kistora

https://chatgpt.com/share/6b2cb82a-2c34-83ee-8bf3-0ca76beb4812

A modern Windows desktop application for **direct, original-quality** playback and viewing of video, image, RAW, and audio files — built with **Electron, React, TypeScript, Vite, Tailwind CSS, SQLite (`sql.js`), libmpv/mpv, FFmpeg/FFprobe, and ImageMagick Q16-HDRI (with `libheif` + `LibRaw`)**.

> **Core Philosophy:** Open the original file. Decode it directly. Display the best possible original quality. Never force conversion, compression, or re-encoding.

## Features

- **Native Video Playback (`mpv` / `libmpv` 0.42 + `gpu-next` D3D11)**: Zero-copy embedded child HWND with hardware decoding (`auto-safe`, `d3d11va`, `nvdec`, software fallback), HDR10 / HLG / Dolby Vision metadata handling, multi-audio track switching, SRT/ASS/SSA/SUB/VTT subtitles + delay controls, playback speed (0.25x–3x), frame-by-frame stepping, rotation, aspect override, A-B loop, snapshots, and live diagnostics.
- **Smart Media Detection (`ffprobe`)**: Inspects real container headers, codecs, resolution, frame rate (CFR/VFR), bit depth, color primaries/transfer/space, HDR metadata, and Apple device tags instead of trusting file extensions alone.
- **Image & RAW Viewer (`ImageMagick Q16-HDRI` + `libheif` + `LibRaw`)**: Decodes HEIC, HEIF, Apple ProRAW/DNG, DSLR RAW (CR2/CR3/NEF/ARW/RAF/ORF/RW2), JXL, AVIF, TIFF, PSD, PNG, JPEG, WebP, GIF, BMP, ICO, and SVG **directly in memory** — zero converted sidecar files written to disk. Includes zoom, pan, rotate, fit/1:1, sibling navigation, slideshow, and EXIF inspection.
- **Audio Player (`mpv --vid=no`)**: Direct playback for FLAC, ALAC, WAV, AIFF, AAC, M4A, MP3, Opus, OGG, WMA, AC-3, DTS, and AMR with embedded album artwork extraction, track switching, and speed control.
- **Local Library (`sql.js` SQLite)**: Recently opened history, resume last playback position, playlists, watched folders + direct Explorer directory browser, search, and SHA-256 original-file integrity verification.
- **Security**: Context isolation, sandboxed renderer, Node integration disabled, strict CSP, validated IPC file paths, no arbitrary shell execution, and isolated native decoder process.
- **Windows Integration**: Single-instance lock, Explorer multi-file CLI routing, custom multi-size `icon.ico`, NSIS installer config (`electron-builder.yml`), and opt-in HKCU Open With script.

## Development Commands

```bash
npm install
npm run generate:icon       # Generate build/icon.{svg,png,ico}
npm run typecheck           # Type-check renderer & main process
npm run build               # Build Vite renderer + Electron main
npm start                   # Launch Kistora
npm run test:media:generate # Create 23-file real-codec verification suite
npm run test:media:verify   # Verify decoding & unchanged SHA-256 hashes
npm run dist:win            # Build Windows NSIS installer (.exe) in release/
```

## Documentation

- [Supported Formats & Verification Status](docs/SUPPORTED_FORMATS.md)
- [Architecture & Security](docs/ARCHITECTURE.md)
- [Licensing, Patents & Redistribution](docs/LICENSING.md)
