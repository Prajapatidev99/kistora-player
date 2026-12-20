# Licensing, Codec Patents, and Redistribution Notes

> **Important:** Open-source software licenses (MIT, LGPL, GPL, Apache, BSD) govern copyright of the source code and binaries. **They do NOT automatically grant patent licenses** for patented media codecs such as H.264/AVC, H.265/HEVC, AAC, or HEIC/HEIF container formats, nor trademark rights for formats like Dolby Vision.

Before distributing a packaged installer commercially or publicly, review the following checklist carefully.

## 1. Modular Engine Design

Kistora resolves native media libraries dynamically in this order (`src/main/native/engine-resolver.ts`):
1. User-configured custom executable path (Settings)
2. Bundled portable binaries under `resources/native/` (optional — modular!)
3. System `PATH`
4. WinGet / standard Program Files install locations

This allows shipping either:
- A thin installer that relies on user-installed system engines (lowest redistribution exposure), **or**
- A self-contained bundle with audited LGPL builds placed in `resources/native/`.

## 2. Third-Party Components

| Component | Typical License | Notes |
| --- | --- | --- |
| Electron / Chromium | MIT (plus component notices) | Include `LICENSES.chromium.html` when redistributing. |
| React, Vite, Tailwind, Lucide | MIT / ISC | Permissive. |
| sql.js (SQLite WASM) | MIT / Public Domain (SQLite) | Permissive. |
| FFmpeg (`Gyan.FFmpeg` full build) | **GPLv3** (or LGPLv2.1+ if built without `--enable-gpl` / `--enable-nonfree`) | Local dev uses full build. For closed-source distribution, replace with an LGPL-only shared build and fulfill dynamic linking & source-offer obligations. |
| mpv / libmpv (`shinchiro` build) | **GPLv2+** (core libmpv can be LGPLv2.1+ depending on build flags) | Check exact build configuration flags before bundling. |
| ImageMagick Q16-HDRI | ImageMagick License (Apache-2.0 style) + delegate licenses | Verify included delegates (`libheif`, `LibRaw`, `libjxl`, `libtiff`, `libwebp`, `lcms2`, Ghostscript if present). |
| libheif | **LGPLv3+** (codecs inside may vary: libde265 LGPL, x265 GPL) | Patent obligations may apply to HEVC-in-HEIF. |
| LibRaw | **LGPLv2.1 / CDDLv1.0** | Note GPL demosaic packs if enabled. |

## 3. Codec Patents & Trademarks

- **H.264 / AVC, H.265 / HEVC, AAC, VVC**: Subject to patent pools (e.g., Via LA, Access Advance). Commercial distributors should consult IP counsel or rely on OS-provided / hardware-vendor decoders where appropriate.
- **HEIC / HEIF**: Combines ISOBMFF framing with HEVC (or AV1) image coding; review HEVC patent obligations.
- **AV1, VP8, VP9, Opus, FLAC, Vorbis, JPEG XL**: Royalty-free specifications (still review third-party patent disclosures if distributing widely).
- **Dolby Vision / Dolby Digital (AC-3) / DTS**: Trademarks and proprietary technologies require licensing to advertise official certification or distribute proprietary encoders/decoders. Kistora uses standard open-source FFmpeg/libplacebo metadata inspection and tone-mapping/passthrough where hardware and drivers permit — it makes **no claim of Dolby Laboratories certification**.

## 4. Redistribution Checklist

- [ ] Replace dev GPL FFmpeg/mpv binaries with audited builds matching your license policy.
- [ ] Bundle complete corresponding copyright notices & `LICENSE` files.
- [ ] Provide written source-code access where required by LGPL/GPL.
- [ ] Complete patent/trademark review for H.264, HEVC, AAC, HEIC, Dolby Vision, and DTS before commercial release.
- [ ] Sign Windows installer executable (`.exe`) with a code-signing certificate for SmartScreen reputation.
