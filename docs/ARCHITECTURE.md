# Kistora — Architecture & Security

## Core Guarantee

**Never convert, compress, re-encode, or modify original media files.**
All media files are opened strictly read-only. Decoded frames, audio PCM samples, and RAW/HEIC display buffers exist temporarily in memory only. Preview thumbnails for the library grid are cached inside the application's private `userData/cache/thumbnails` folder and never alongside original files.

## Process Isolation & Rendering Pipeline

```
┌──────────────────────────────────────────────────────────────────────┐
│ Electron Main Process (Node.js, privileged)                          │
│                                                                      │
│  ┌─────────────────────┐  ┌──────────────────┐  ┌─────────────────┐  │
│  │ Smart Detection     │  │ Image Decoder    │  │ SQLite (sql.js) │  │
│  │ ffprobe.ts          │  │ image-decoder.ts │  │ library.sqlite  │  │
│  │ Container/HDR/DV    │  │ Magick/libheif/  │  │ History/Resume/ │  │
│  │ Extension mismatch  │  │ LibRaw -> stdout │  │ Playlists/Prefs │  │
│  └─────────────────────┘  └──────────────────┘  └─────────────────┘  │
│                                                                      │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ MpvController (mpv-controller.ts)                              │  │
│  │ Named-pipe JSON IPC (\\.\pipe\ump-mpv-*)  +  child HWND (--wid)│  │
│  └──────────────────────────────┬─────────────────────────────────┘  │
└─────────────────────────────────┼────────────────────────────────────┘
                                  │ Separate Native OS Process
                    ┌─────────────▼──────────────┐
                    │ mpv.exe / libmpv (0.42+)   │
                    │ vo=gpu-next, gpu-api=d3d11 │
                    │ hwdec=auto-safe / d3d11va  │
                    │ HDR10 / HLG / Dolby Vision │
                    │ Zero-copy presentation     │
                    └────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│ Electron Renderer Process (Sandboxed, no Node.js)                    │
│  - contextIsolation: true, nodeIntegration: false, sandbox: true     │
│  - Strict Content-Security-Policy                                    │
│  - React 19 + TypeScript + Tailwind CSS v4                           │
│  - Communicates strictly via contextBridge (`window.ump`)            │
│  - Docked trays push video HWND up via ResizeObserver (no clipping!) │
└──────────────────────────────────────────────────────────────────────┘
```

## Security Controls

1. **Sandboxed Renderer**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
2. **Strict Preload Bridge**: Exposes only typed IPC wrappers (`src/preload/index.ts`); raw `ipcRenderer` and `fs` are never exposed.
3. **Path Validation**: Every file path entering main-process IPC passes through `validateLocalPath()` (`src/main/security.ts`), rejecting null bytes, NT device namespace escapes (`\\.\`, `\\?\`), invalid types, and non-existent targets.
4. **Navigation Lock**: `setWindowOpenHandler` denies all popups; `will-navigate` restricts navigation to local app bundle (and Vite dev server during development).
5. **Opt-in Windows Integration**: File association / context menu script (`register-open-with.ps1`) targets current-user `HKCU\Software\Classes` only and is never executed silently.
6. **Zero Arbitrary Execution**: Subprocesses are always spawned with `execFile` / `spawn` argument arrays (never shell string interpolation).
