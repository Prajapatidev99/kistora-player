export interface ShortcutDef {
  keys: string;
  action: string;
  scope: 'Global' | 'Video / Audio' | 'Image';
}

export const KEYBOARD_SHORTCUTS: ShortcutDef[] = [
  { keys: 'Ctrl + O', action: 'Open media file(s)', scope: 'Global' },
  { keys: 'Ctrl + Shift + O', action: 'Open folder', scope: 'Global' },
  { keys: 'Ctrl + I', action: 'Toggle Media Info inspector', scope: 'Global' },
  { keys: 'Ctrl + F', action: 'Focus search', scope: 'Global' },
  { keys: 'F11 / F', action: 'Toggle fullscreen', scope: 'Global' },
  { keys: 'Escape', action: 'Exit fullscreen / close overlay', scope: 'Global' },
  { keys: 'Space / K', action: 'Play / Pause', scope: 'Video / Audio' },
  { keys: '← / →', action: 'Seek backward / forward', scope: 'Video / Audio' },
  { keys: 'Shift + ← / →', action: 'Seek ±15 seconds', scope: 'Video / Audio' },
  { keys: '↑ / ↓', action: 'Volume up / down', scope: 'Video / Audio' },
  { keys: 'M', action: 'Toggle mute', scope: 'Video / Audio' },
  { keys: '[ / ]', action: 'Decrease / increase playback speed', scope: 'Video / Audio' },
  { keys: 'Backspace', action: 'Reset speed to 1.0x', scope: 'Video / Audio' },
  { keys: ', / .', action: 'Previous / next frame', scope: 'Video / Audio' },
  { keys: 'S', action: 'Save frame snapshot (to Pictures)', scope: 'Video / Audio' },
  { keys: 'D', action: 'Toggle live diagnostics overlay', scope: 'Video / Audio' },
  { keys: '← / →', action: 'Previous / next image', scope: 'Image' },
  { keys: '+ / -', action: 'Zoom in / out', scope: 'Image' },
  { keys: '0', action: 'Fit image to screen', scope: 'Image' },
  { keys: '1', action: 'Actual size (100%)', scope: 'Image' },
  { keys: 'R / Shift+R', action: 'Rotate 90° clockwise / counter-clockwise', scope: 'Image' },
  { keys: 'P', action: 'Start / stop slideshow', scope: 'Image' },
];
