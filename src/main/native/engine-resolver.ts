import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { AppSettings, EngineInfo, EngineStatus } from '../../shared/types';

const execFileAsync = promisify(execFile);

export interface ResolvedEngines {
  ffmpeg: EngineInfo;
  ffprobe: EngineInfo;
  mpv: EngineInfo;
  magick: EngineInfo;
  magickDelegates: string[];
}

let cachedEngines: ResolvedEngines | null = null;
let cachedSettingsSig = '';

function getBundledDirs(): string[] {
  const dirs: string[] = [];
  if (process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'native'));
    dirs.push(path.join(process.resourcesPath, 'native', 'ffmpeg'));
    dirs.push(path.join(process.resourcesPath, 'native', 'mpv'));
    dirs.push(path.join(process.resourcesPath, 'native', 'imagemagick'));
  }
  const cwd = process.cwd();
  dirs.push(path.join(cwd, 'resources', 'native'));
  dirs.push(path.join(cwd, 'resources', 'native', 'ffmpeg'));
  dirs.push(path.join(cwd, 'resources', 'native', 'mpv'));
  dirs.push(path.join(cwd, 'resources', 'native', 'imagemagick'));
  return dirs;
}

function searchWingetAndSystemDirs(executableNames: string[]): string[] {
  const candidates: string[] = [];
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  // WinGet Links shim directory
  const wingetLinks = path.join(localAppData, 'Microsoft', 'WinGet', 'Links');
  for (const name of executableNames) {
    candidates.push(path.join(wingetLinks, name));
  }

  // WinGet Packages directory scan (shallow & bounded)
  const wingetPkgs = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(wingetPkgs)) {
    try {
      const entries = fs.readdirSync(wingetPkgs, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const lower = entry.name.toLowerCase();
        if (
          !lower.includes('ffmpeg') &&
          !lower.includes('mpv') &&
          !lower.includes('imagemagick')
        ) {
          continue;
        }
        const pkgDir = path.join(wingetPkgs, entry.name);
        for (const name of executableNames) {
          candidates.push(path.join(pkgDir, name));
          candidates.push(path.join(pkgDir, 'bin', name));
        }
        // Check one subdirectory level (e.g. ffmpeg-9.1-full_build/bin/ffmpeg.exe)
        try {
          const subs = fs.readdirSync(pkgDir, { withFileTypes: true });
          for (const sub of subs) {
            if (!sub.isDirectory()) continue;
            for (const name of executableNames) {
              candidates.push(path.join(pkgDir, sub.name, name));
              candidates.push(path.join(pkgDir, sub.name, 'bin', name));
            }
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  // Common Program Files install directories
  const commonDirs = [
    path.join(programFiles, 'mpv'),
    path.join(programFiles, 'mpv-player'),
    path.join(localAppData, 'Programs', 'mpv'),
    path.join(programFiles, 'ffmpeg', 'bin'),
    'C:\\ffmpeg\\bin',
    'C:\\mpv',
    path.join(programFilesX86, 'mpv'),
  ];

  // ImageMagick creates versioned folders like "ImageMagick-7.1.2-Q16-HDRI"
  if (fs.existsSync(programFiles)) {
    try {
      for (const entry of fs.readdirSync(programFiles, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.toLowerCase().startsWith('imagemagick')) {
          commonDirs.push(path.join(programFiles, entry.name));
        }
        if (entry.isDirectory() && entry.name.toLowerCase().includes('mpv')) {
          commonDirs.push(path.join(programFiles, entry.name));
        }
      }
    } catch {
      // ignore
    }
  }

  for (const dir of commonDirs) {
    for (const name of executableNames) {
      candidates.push(path.join(dir, name));
    }
  }

  return candidates;
}

async function findInPath(executable: string): Promise<string | null> {
  try {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    const { stdout } = await execFileAsync(cmd, [executable], { timeout: 3000, windowsHide: true });
    const first = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s && fs.existsSync(s));
    return first || null;
  } catch {
    return null;
  }
}

async function getVersionLine(exePath: string, args: string[]): Promise<string | null> {
  try {
    const { stdout, stderr } = await execFileAsync(exePath, args, {
      timeout: 5000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    const combined = (stdout || stderr || '').trim();
    const first = combined.split(/\r?\n/).find((l) => l.trim().length > 0);
    return first ? first.trim().slice(0, 140) : null;
  } catch {
    return null;
  }
}

async function getMagickDelegates(exePath: string): Promise<string[]> {
  try {
    const { stdout } = await execFileAsync(exePath, ['-version'], {
      timeout: 5000,
      windowsHide: true,
    });
    const match = stdout.match(/Delegates\s*\([^)]*\):\s*(.+)/i);
    if (!match) return [];
    return match[1]
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function locateExecutable(
  name: EngineInfo['name'],
  exeNames: string[],
  customPath: string | undefined,
  versionArgs: string[]
): Promise<EngineInfo> {
  // 1. User-configured custom path
  if (customPath && customPath.trim() && fs.existsSync(customPath.trim())) {
    const p = customPath.trim();
    return {
      name,
      available: true,
      path: p,
      source: 'system',
      version: await getVersionLine(p, versionArgs),
    };
  }

  // 2. Bundled portable binaries inside resources/native
  for (const dir of getBundledDirs()) {
    for (const exe of exeNames) {
      const candidate = path.join(dir, exe);
      if (fs.existsSync(candidate)) {
        return {
          name,
          available: true,
          path: candidate,
          source: 'bundled',
          version: await getVersionLine(candidate, versionArgs),
        };
      }
    }
  }

  // 3. System PATH
  for (const exe of exeNames) {
    const found = await findInPath(exe);
    if (found) {
      return {
        name,
        available: true,
        path: found,
        source: 'path',
        version: await getVersionLine(found, versionArgs),
      };
    }
  }

  // 4. WinGet & common Program Files install locations
  for (const candidate of searchWingetAndSystemDirs(exeNames)) {
    if (fs.existsSync(candidate)) {
      const isWinget = candidate.toLowerCase().includes('winget');
      return {
        name,
        available: true,
        path: candidate,
        source: isWinget ? 'winget' : 'system',
        version: await getVersionLine(candidate, versionArgs),
      };
    }
  }

  return {
    name,
    available: false,
    path: null,
    source: 'missing',
    version: null,
    details: `${exeNames[0]} not found in bundled resources, PATH, or WinGet directories.`,
  };
}

export async function resolveEngines(
  settings?: Partial<AppSettings>,
  forceRefresh = false
): Promise<ResolvedEngines> {
  const sig = JSON.stringify({
    ff: settings?.customFfmpegPath || '',
    mpv: settings?.customMpvPath || '',
    magick: settings?.customMagickPath || '',
  });
  if (!forceRefresh && cachedEngines && cachedSettingsSig === sig) {
    return cachedEngines;
  }

  const [ffmpeg, ffprobe, mpv, magick] = await Promise.all([
    locateExecutable('ffmpeg', ['ffmpeg.exe', 'ffmpeg'], settings?.customFfmpegPath, ['-version']),
    locateExecutable('ffprobe', ['ffprobe.exe', 'ffprobe'], undefined, ['-version']),
    locateExecutable('mpv', ['mpv.exe', 'mpv'], settings?.customMpvPath, ['--version']),
    locateExecutable('magick', ['magick.exe', 'magick'], settings?.customMagickPath, ['-version']),
  ]);

  // If custom ffmpeg path was provided, check sibling ffprobe
  if (!ffprobe.available && ffmpeg.available && ffmpeg.path) {
    const sibling = path.join(path.dirname(ffmpeg.path), 'ffprobe.exe');
    if (fs.existsSync(sibling)) {
      ffprobe.available = true;
      ffprobe.path = sibling;
      ffprobe.source = ffmpeg.source;
      ffprobe.version = await getVersionLine(sibling, ['-version']);
    }
  }

  const magickDelegates = magick.available && magick.path ? await getMagickDelegates(magick.path) : [];

  cachedEngines = { ffmpeg, ffprobe, mpv, magick, magickDelegates };
  cachedSettingsSig = sig;
  return cachedEngines;
}

export async function getEngineStatus(settings?: Partial<AppSettings>): Promise<EngineStatus> {
  const engines = await resolveEngines(settings, false);
  return {
    ffmpeg: engines.ffmpeg,
    ffprobe: engines.ffprobe,
    mpv: engines.mpv,
    magick: engines.magick,
    magickDelegates: engines.magickDelegates,
    sqliteBackend: 'sql.js',
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron || 'unknown',
    chromeVersion: process.versions.chrome || 'unknown',
    nodeVersion: process.versions.node,
  };
}
