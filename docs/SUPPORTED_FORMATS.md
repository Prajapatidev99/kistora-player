# Kistora — Supported Formats & Verification Status

> Per project policy, no format is claimed as end-to-end verified until actually decoded with `VO=OK` (`gpu-next` D3D11 for video) / in-memory PNG output (for images) and unchanged SHA-256 hashes.

## Verified End-to-End (34 / 34 Real-Codec Test Suite — `0` Failed)

Every file below passed `npm run test:media:verify` with **unchanged SHA-256 hashes before and after decoding**.

### Video — All 17 Verified (`VO=[gpu-next]` D3D11)
| Test File | Container | Codec | Specs | Notes |
| --- | --- | --- | --- | --- |
| `iphone_hevc_10bit_60fps.mov` | QuickTime MOV | HEVC (`hvc1`) | 1280×720, 10-bit, 60 FPS | iPhone QuickTime metadata |
| `iphone_h264_1080p.mov` | QuickTime MOV | H.264 / AVC | 1920×1080, 8-bit, 30 FPS | Apple MOV metadata |
| `prores_sample.mov` | QuickTime MOV | **Apple ProRes 422** | 640×360, 10-bit, 24 FPS | PCM audio |
| `hdr10_10bit_sample.mkv` | Matroska MKV | HEVC Main10 | 1280×720, 10-bit, 30 FPS | **HDR10** (BT.2020 + PQ) |
| `mkv_hevc_multitrack.mkv` | Matroska MKV | HEVC | 960×540, 8-bit, 24 FPS | Multi-audio (eng/spa) |
| `av1_sample.mkv` | Matroska MKV | AV1 (SVT-AV1) | 640×360, 8-bit, 24 FPS | Opus audio |
| `webm_vp9_sample.webm` | WebM | VP9 | 640×360, 8-bit, 30 FPS | Opus audio |
| `mp4_h264_standard.mp4` | MP4 | H.264 / AVC | 1280×720, 8-bit, 30 FPS | + external `.srt` |
| `sample_m4v.m4v` | Apple M4V | H.264 / AVC | 640×360, 8-bit, 24 FPS | AAC audio |
| `sample_real_avi.avi` | AVI | MPEG-4 Part 2 | 640×360, 8-bit, 24 FPS | Real AVI container |
| `mismatched_container.avi` | MP4 inside `.avi` | H.264 / AVC | 1280×720, 8-bit, 30 FPS | **Mismatch detected!** |
| `sample_wmv.wmv` | ASF / WMV | WMV2 | 640×360, 8-bit, 24 FPS | WMAv2 audio |
| `sample_flv.flv` | FLV | FLV1 | 640×360, 8-bit, 24 FPS | MP3 audio |
| `sample_mpeg2.mpg` | MPEG-PS | MPEG-2 | 640×360, 8-bit, 25 FPS | MP2 audio |
| `sample_ts.ts` | MPEG-TS | H.264 / AVC | 640×360, 8-bit, 25 FPS | AAC audio |
| `sample_ogv.ogv` | Ogg | Theora | 640×360, 8-bit, 24 FPS | Vorbis audio |
| `sample_3gp.3gp` | 3GPP | H.263 | 352×288, 8-bit, 24 FPS | AAC audio |

### Images — All 8 Verified (In-Memory Decode)
| Test File | Format | Specs | Decoder |
| --- | --- | --- | --- |
| `sample_avif.avif` | AVIF | 1280×720, 12-bit | Direct Stream (`libheif 1.23.7` `rw+`) |
| `sample_jxl.jxl` | JPEG XL | 1280×720, 16-bit | ImageMagick Q16-HDRI |
| `sample_tiff_16bit.tif` | TIFF | 1280×720, 16-bit | ImageMagick Q16-HDRI |
| `sample_png.png` | PNG | 1280×720 | Direct Original Stream |
| `sample_jpeg.jpg` | JPEG | 1280×720 | Direct Original Stream |
| `sample_webp.webp` | WebP | 1280×720, 8-bit | Direct Original Stream |
| `sample_gif.gif` | GIF | 1280×720 | Direct Original Stream |
| `sample_bmp.bmp` | BMP | 1280×720 | Direct Original Stream |

### Audio — All 9 Verified
| Test File | Container | Codec | Sample Rate / Channels |
| --- | --- | --- | --- |
| `sample_lossless.flac` | FLAC | FLAC | 48 kHz, 1ch |
| `sample_alac.m4a` | M4A | ALAC | 44.1 kHz, 1ch |
| `sample_aac.aac` | AAC | AAC | 44.1 kHz, 1ch |
| `sample_opus.opus` | OGG | Opus | 48 kHz, 1ch |
| `sample_ogg.ogg` | OGG | Vorbis | 44.1 kHz, 1ch |
| `sample_wav.wav` | WAV | PCM S16LE | 44.1 kHz, 1ch |
| `sample_aiff.aiff` | AIFF | PCM S16BE | 44.1 kHz, 1ch |
| `sample_mp3.mp3` | MP3 | MP3 | 44.1 kHz, 1ch |
| `sample_ac3.ac3` | AC-3 | Dolby Digital | 44.1 kHz, 1ch |

## Engine-Supported — Requires Genuine Device Sample for Sign-Off
- **iPhone HEIC / HEIF** (`libheif 1.23.7`, read-only `r--` delegate — never faked as PNG)
- **Apple ProRAW / DNG & DSLR RAW (`CR2`/`CR3`/`NEF`/`ARW`/`RAF`/`ORF`/`RW2`/`RAW`)** (`LibRaw 0.22.3-Release` built into ImageMagick Q16-HDRI)
- **Dolby Vision Profiles 5 / 7 / 8.4** (metadata inspection + `libplacebo v7.387.0` tone-mapping / passthrough where hardware/display supports HDR)
- **HDR10+**, **iPhone Cinematic / Slow-Mo 120–240 FPS / Live Photos**, **DNxHD / DNxHR**, **VOB / MTS / M2TS**, **PSD**, **WMA**, **DTS**, **AMR**
