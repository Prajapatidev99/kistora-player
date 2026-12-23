import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  HardDrive,
  Keyboard,
  ShieldCheck,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { KEYBOARD_SHORTCUTS } from '../../shared/shortcuts';
import type { AppSettings, DiagnosticLogEntry, EngineStatus } from '../../shared/types';
import { formatBytes } from '../utils/format';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: (partial: Partial<AppSettings>) => Promise<void>;
  diagnostics: DiagnosticLogEntry[];
  onClearDiagnostics: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  diagnostics,
  onClearDiagnostics,
}) => {
  const [engines, setEngines] = useState<EngineStatus | null>(null);
  const [winInfo, setWinInfo] = useState<{
    isPackaged: boolean;
    executablePath: string;
    supportedExtensionsCount: number;
    fileAssociationScriptPath: string | null;
  } | null>(null);
  const [cacheMsg, setCacheMsg] = useState<string | null>(null);

  useEffect(() => {
    void window.ump.getEngineStatus().then(setEngines);
    void window.ump.getWindowsIntegrationInfo().then(setWinInfo);
  }, []);

  const handleClearCache = async () => {
    const res = await window.ump.clearThumbnailCache();
    setCacheMsg(`Cleared ${formatBytes(res.clearedBytes)} of cached preview thumbnails. Original media untouched.`);
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings & Diagnostics</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Configure direct hardware decoding, HDR pipeline, RAW development, and inspect native engines.
          </p>
        </div>

        {/* Appearance & Playback */}
        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-4 text-sm font-semibold">Playback & Display</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>Theme</span>
              <select
                value={settings.theme}
                onChange={(e) => void onUpdate({ theme: e.target.value as AppSettings['theme'] })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="dark">Dark (Obsidian)</option>
                <option value="light">Light (Alabaster)</option>
                <option value="system">Follow Windows System</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>Hardware Video Decoding</span>
              <select
                value={settings.hwdec}
                onChange={(e) => void onUpdate({ hwdec: e.target.value as AppSettings['hwdec'] })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="auto-safe">Auto Safe (D3D11VA / Intel QSV / NVDEC + SW fallback)</option>
                <option value="d3d11va">D3D11VA (Direct zero-copy, best for HDR)</option>
                <option value="d3d11va-copy">D3D11VA Copy (Compatible)</option>
                <option value="nvdec">NVIDIA NVDEC</option>
                <option value="no">Software Decoding Only (FFmpeg CPU)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>HDR & Color Handling</span>
              <select
                value={settings.hdrMode}
                onChange={(e) => void onUpdate({ hdrMode: e.target.value as AppSettings['hdrMode'] })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="auto">Auto (Pass-through HDR metadata to Windows display)</option>
                <option value="passthrough">Prefer HDR Passthrough</option>
                <option value="tone-map">Tone-Map HDR to SDR (BT.2446a)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>GPU Output API</span>
              <select
                value={settings.gpuApi}
                onChange={(e) => void onUpdate({ gpuApi: e.target.value as AppSettings['gpuApi'] })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="d3d11">Direct3D 11 (Recommended for Windows 10/11)</option>
                <option value="vulkan">Vulkan (libplacebo)</option>
                <option value="auto">Auto</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>RAW / ProRAW Pipeline Quality</span>
              <select
                value={settings.rawQuality}
                onChange={(e) => void onUpdate({ rawQuality: e.target.value as AppSettings['rawQuality'] })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="high">Full Resolution Demosaic (Best Quality)</option>
                <option value="balanced">Balanced Fast Half-Size Preview</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>Arrow Key Seek Step (seconds)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.seekStepSeconds}
                onChange={(e) => void onUpdate({ seekStepSeconds: Math.max(1, Number(e.target.value) || 5) })}
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-6 text-xs text-white">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={settings.incognitoMode}
                onChange={(e) => void onUpdate({ incognitoMode: e.target.checked })}
              />
              <span className={settings.incognitoMode ? 'font-semibold text-red-400' : ''}>
                Private / Incognito Mode
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={settings.rememberPosition}
                onChange={(e) => void onUpdate({ rememberPosition: e.target.checked })}
              />
              <span>Remember last playback position</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={settings.autoplayNext}
                onChange={(e) => void onUpdate({ autoplayNext: e.target.checked })}
              />
              <span>Auto-play next item in queue</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={settings.rawAutoBright}
                onChange={(e) => void onUpdate({ rawAutoBright: e.target.checked })}
              />
              <span>Auto-level RAW / ProRAW exposure in memory</span>
            </label>
          </div>
        </section>

        {/* Native Decoding Engines */}
        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold">Native Media Engines</h2>
          </div>

          {engines && (
            <div className="space-y-2.5 text-xs">
              {[engines.mpv, engines.ffmpeg, engines.ffprobe, engines.magick].map((e) => (
                <div
                  key={e.name}
                  className="flex flex-col justify-between gap-1 rounded-xl border p-3 sm:flex-row sm:items-center"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5">
                    {e.available ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                    )}
                    <div>
                      <div className="font-semibold uppercase">
                        {e.name}{' '}
                        <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] font-normal lowercase">
                          {e.source}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {e.path || e.details}
                      </div>
                    </div>
                  </div>
                  {e.version && (
                    <div className="max-w-xs truncate text-right text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                      {e.version}
                    </div>
                  )}
                </div>
              ))}

              {engines.magickDelegates.length > 0 && (
                <div className="pt-2">
                  <div className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    ImageMagick Q16-HDRI Built-in Delegates (libheif, LibRaw, JXL, TIFF, etc.)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {engines.magickDelegates.map((d) => (
                      <span
                        key={d}
                        className="rounded-md px-1.5 py-0.5 font-mono text-[10px]"
                        style={{
                          background: ['heic', 'raw', 'jxl', 'tiff', 'webp', 'openexr'].includes(d.toLowerCase())
                            ? 'var(--accent-soft)'
                            : 'var(--bg-hover)',
                          color: ['heic', 'raw', 'jxl', 'tiff', 'webp', 'openexr'].includes(d.toLowerCase())
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                        }}
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Runtime: Electron {engines.electronVersion} · Chromium {engines.chromeVersion} · Node {engines.nodeVersion} · SQLite ({engines.sqliteBackend})
              </div>
            </div>
          )}
        </section>

        {/* Cache & Windows Integration */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold">Thumbnail Cache</h2>
            </div>
            <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              Tiny grid preview thumbnails are stored only inside the app&apos;s private userData folder. Original files are never modified.
            </p>
            <button
              onClick={() => void handleClearCache()}
              className="btn-secondary mt-3 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear Thumbnail Cache
            </button>
            <label className="mt-3 flex items-center gap-2 text-[11px] text-white">
              <span>Max cache (MB):</span>
              <input
                type="number"
                min={20}
                max={2000}
                value={settings.thumbnailCacheLimitMB}
                onChange={(e) => void onUpdate({ thumbnailCacheLimitMB: Math.max(20, Number(e.target.value) || 250) })}
                className="w-20 rounded-md border px-2 py-1 text-[11px] outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: '#fff' }}
              />
            </label>
            <button
              onClick={async () => {
                const res = await window.ump.clearAllAppData();
                setCacheMsg(`Cleared all app data (${formatBytes(res.clearedBytes)} cache). Original files untouched.`);
              }}
              className="mt-3 flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear All App Data
            </button>
            {cacheMsg && <div className="mt-2 text-[11px] text-emerald-400">{cacheMsg}</div>}
          </div>

          <div className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold">Windows Explorer Integration</h2>
            </div>
            {winInfo && (
              <div className="space-y-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <div>Supported extensions: <b>{winInfo.supportedExtensionsCount}</b></div>
                <div>Opt-in Open With script (HKCU, safe):</div>
                <div className="break-all rounded bg-black/25 p-2 font-mono text-[10px]">
                  {winInfo.fileAssociationScriptPath || 'Unavailable'}
                </div>
                {winInfo.fileAssociationScriptPath && (
                  <button
                    onClick={() => void window.ump.revealInExplorer(winInfo.fileAssociationScriptPath!)}
                    className="mt-1 text-[11px] font-medium underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Reveal registration script in Explorer
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-3 flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold">Keyboard Shortcuts</h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {KEYBOARD_SHORTCUTS.map((sc) => (
              <div
                key={`${sc.scope}-${sc.keys}`}
                className="flex items-center justify-between rounded-lg px-3 py-1.5 text-[11.5px]"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>{sc.action}</span>
                <kbd className="rounded bg-black/30 px-2 py-0.5 font-mono text-[10px] font-semibold">
                  {sc.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        {/* Diagnostics log */}
        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-semibold">Diagnostics & Decoder Log</h2>
            </div>
            <button
              onClick={() => void onClearDiagnostics()}
              className="rounded-lg border px-2.5 py-1 text-[11px]"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Clear Log
            </button>
          </div>
          <div
            className="max-h-56 overflow-y-auto rounded-xl border p-3 font-mono text-[10.5px]"
            style={{ background: '#07090d', borderColor: 'var(--border-subtle)' }}
          >
            {diagnostics.length === 0 ? (
              <div className="text-slate-500">No diagnostic entries yet.</div>
            ) : (
              [...diagnostics].reverse().map((d, idx) => (
                <div key={idx} className="py-0.5">
                  <span className="text-slate-500">[{new Date(d.timestamp).toLocaleTimeString()}]</span>{' '}
                  <span
                    className={
                      d.level === 'error' || d.level === 'warn'
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }
                  >
                    {d.level.toUpperCase()}
                  </span>{' '}
                  <span className="text-sky-400">({d.source})</span>{' '}
                  <span className="text-slate-200">{d.message}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
