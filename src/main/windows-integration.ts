import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { ALL_MEDIA_EXTENSIONS } from '../shared/formats';

/**
 * Generates an opt-in Windows per-user (HKCU) file association & "Open with" registration script.
 * Never mutates the Windows registry automatically or silently.
 */
export function ensureWindowsAssociationScript(): string | null {
  try {
    const dir = path.join(app.getPath('userData'), 'windows-integration');
    fs.mkdirSync(dir, { recursive: true });
    const scriptPath = path.join(dir, 'register-open-with.ps1');
    const exePath = process.execPath.replace(/'/g, "''");
    const exts = ALL_MEDIA_EXTENSIONS.map((e) => `'.${e}'`).join(', ');

    const content = `# Kistora - Opt-in Windows Explorer "Open With" Registration (Current User only)
$ErrorActionPreference = 'Stop'
$ExePath = '${exePath}'
$AppName = 'Kistora'
$ProgId = 'Kistora.MediaFile'

$Base = "HKCU:\\Software\\Classes\\$ProgId"
New-Item -Path "$Base\\shell\\open\\command" -Force | Out-Null
Set-ItemProperty -Path $Base -Name '(default)' -Value 'Kistora Media File'
Set-ItemProperty -Path "$Base\\shell\\open\\command" -Name '(default)' -Value ('"' + $ExePath + '" "%1"')
New-Item -Path "$Base\\DefaultIcon" -Force | Out-Null
Set-ItemProperty -Path "$Base\\DefaultIcon" -Name '(default)' -Value ($ExePath + ',0')

$Extensions = @(${exts})
foreach ($Ext in $Extensions) {
  $OpenWithKey = "HKCU:\\Software\\Classes\\$Ext\\OpenWithProgids"
  New-Item -Path $OpenWithKey -Force | Out-Null
  New-ItemProperty -Path $OpenWithKey -Name $ProgId -Value ([byte[]]@()) -PropertyType Binary -Force | Out-Null
}

# Context menu entry for all media files
$MenuKey = 'HKCU:\\Software\\Classes\\*\\shell\\OpenWithKistora'
New-Item -Path "$MenuKey\\command" -Force | Out-Null
Set-ItemProperty -Path $MenuKey -Name '(default)' -Value "Open with $AppName"
Set-ItemProperty -Path $MenuKey -Name 'Icon' -Value $ExePath
Set-ItemProperty -Path "$MenuKey\\command" -Name '(default)' -Value ('"' + $ExePath + '" "%1"')

Write-Host "Registered Kistora in Windows 'Open With' for $($Extensions.Count) formats." -ForegroundColor Green
`;
    fs.writeFileSync(scriptPath, content, 'utf8');
    return scriptPath;
  } catch {
    return null;
  }
}

export function extractMediaPathsFromArgv(argv: string[]): string[] {
  const results: string[] = [];
  // Skip electron binary & app entry path
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg || arg.startsWith('-')) continue;
    if (arg === '.' || arg.toLowerCase().endsWith('dist-electron\\main\\index.js')) continue;
    const cleaned = arg.replace(/^"|"$/g, '');
    if (fs.existsSync(cleaned)) {
      try {
        if (fs.statSync(cleaned).isFile()) {
          results.push(path.resolve(cleaned));
        }
      } catch {
        // ignore
      }
    }
  }
  return results;
}
