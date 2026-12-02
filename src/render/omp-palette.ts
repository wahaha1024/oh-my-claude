import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Oh My Claude — per-field statusline palette, mirroring OMP's statusline tokens.
// Default theme: light-catppuccin (matches the reference screenshot).
// To switch to the dark Obsidian palette, change the `THEME` selector below.
// Source of truth for both palettes: E:/OMP omp-zh-src .../modes/theme/defaults/{light-catppuccin,obsidian}.json

export interface OmpPalette {
  brand: string;
  model: string;
  path: string;
  sessionName: string;
  subagents: string;
  input: string;
  output: string;
  cache: string;
  cacheHit: string;
  cacheTimer: string;
  rate: string;
  cost: string;
  context: string;
  time: string;
  phaseThink: string;
  phaseAnswer: string;
  sep: string;
  critical: string;
  muted: string;
  // Thinking-level ramp (OMP thinkingOff..thinkingXhigh).
  think: Record<string, string>;
}

export const LIGHT: OmpPalette = {
  brand: '#8839ef',
  model: '#ea76cb',
  path: '#179299',
  sessionName: '#8839ef',
  subagents: '#8839ef',
  input: '#40a02b',
  output: '#8839ef',
  cache: '#df8e1d',
  cacheHit: '#179299',
  cacheTimer: '#04a5e5',
  rate: '#209fb5',
  cost: '#e64553',
  context: '#7287fd',
  // Distinct from sessionName/time neighbors so two adjacent fields never share a hue.
  time: '#df8e1d',
  phaseThink: '#1e66f5',
  phaseAnswer: '#40a02b',
  sep: '#bcc0cc',
  critical: '#d20f39',
  muted: '#6c6f85',
  think: { off: '#bcc0cc', minimal: '#9ca0b0', low: '#1e66f5', medium: '#209fb5', high: '#8839ef', xhigh: '#ea76cb', max: '#ea76cb' },
};

export const OBSIDIAN: OmpPalette = {
  brand: '#9d7aff',
  model: '#9d7aff',
  path: '#5cd9ff',
  sessionName: '#9d7aff',
  subagents: '#9d7aff',
  input: '#a6e3a1',
  output: '#5cd9ff',
  cache: '#e5c07b',
  cacheHit: '#56b6c2',
  cacheTimer: '#61afef',
  rate: '#5cd9ff',
  cost: '#ffc942',
  context: '#9e9a95',
  time: '#ffc942',
  phaseThink: '#5cd9ff',
  phaseAnswer: '#a6e3a1',
  sep: '#2b2825',
  critical: '#e5534b',
  muted: '#8a7b6e',
  think: { off: '#6e6960', minimal: '#7a7570', low: '#8a857f', medium: '#9e9a95', high: '#b8b4af', xhigh: '#e8e8ec', max: '#e8e8ec' },
};

// claude-warm (ui-themes) statusline colours → palette. Kept as a literal so the warm
// default works even before the ui-themes mod has seeded any files.
export const WARM: OmpPalette = paletteFromStatusline({
  model: '#d97757', dir: '#f5e6d3', git: '#a3b18a', warn: '#e0a458',
  label: '#a8998a', muted: '#8a7b6e', ok: '#a3b18a', hot: '#e5534b', sep: '#5c4a3d',
});

// Map a ui-themes `statusline` block onto our tokens so /ui-theme switches the HUD too.
export function paletteFromStatusline(sl: Record<string, string | undefined>): OmpPalette {
  const model = sl.model ?? '#d97757';
  const dir = sl.dir ?? '#f5e6d3';
  const ok = sl.ok ?? '#a3b18a';
  const warn = sl.warn ?? '#e0a458';
  const label = sl.label ?? '#a8998a';
  const muted = sl.muted ?? '#8a7b6e';
  const hot = sl.hot ?? '#e5534b';
  const git = sl.git ?? ok;
  const sep = sl.sep ?? '#5c4a3d';
  return {
    brand: model, model, path: dir, sessionName: model, subagents: model,
    input: ok, output: dir, cache: warn, cacheHit: ok, cacheTimer: git, rate: warn,
    cost: warn, context: label, time: warn, phaseThink: model, phaseAnswer: ok,
    sep, critical: hot, muted,
    think: { off: muted, minimal: muted, low: git, medium: label, high: model, xhigh: model, max: model },
  };
}

// Resolve the active palette.
// Order: env OH_MY_CLAUDE_THEME (light|warm|obsidian|dark) → ~/.claude/ui-themes/active (the
// /ui-theme mod writes it) → ~/.claude/settings.json `theme` (…light ⇒ light, else warm).
// Dark (the default when no light theme is chosen) uses the claude-warm palette; obsidian stays
// available via OH_MY_CLAUDE_THEME=obsidian.

function claudeDirs(): string[] {
  return [process.env.CLAUDE_CONFIG_DIR, join(homedir(), '.claude')].filter(Boolean) as string[];
}

function readUiThemesPalette(): OmpPalette | undefined {
  for (const dir of claudeDirs()) {
    try {
      const active = readFileSync(join(dir, 'ui-themes', 'active'), 'utf8').trim();
      if (!active) continue;
      const json = JSON.parse(readFileSync(join(dir, 'ui-themes', `${active}.json`), 'utf8')) as { statusline?: Record<string, string> };
      if (json?.statusline) return paletteFromStatusline(json.statusline);
    } catch { /* no active ui-theme: try next */ }
  }
  return undefined;
}

function readSettingsTheme(): 'light' | 'dark' | undefined {
  for (const dir of claudeDirs()) {
    try {
      const theme = String((JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as { theme?: unknown })?.theme ?? '');
      if (theme) return theme.includes('light') ? 'light' : 'dark';
    } catch { /* unreadable settings: try next */ }
  }
  return undefined;
}

export type OmpThemeMode = 'light' | 'warm' | 'obsidian';

function resolveTheme(): { mode: OmpThemeMode; palette: OmpPalette } {
  const env = process.env.OH_MY_CLAUDE_THEME;
  if (env === 'light') return { mode: 'light', palette: LIGHT };
  if (env === 'obsidian') return { mode: 'obsidian', palette: OBSIDIAN };
  if (env === 'warm' || env === 'dark') return { mode: 'warm', palette: WARM };
  // The /ui-theme choice wins: its statusline section is the palette the person picked.
  // Fall back to the settings.json theme, then claude-warm.
  const ui = readUiThemesPalette();
  if (ui) return { mode: readSettingsTheme() === 'light' ? 'light' : 'warm', palette: ui };
  if (readSettingsTheme() === 'light') return { mode: 'light', palette: LIGHT };
  return { mode: 'warm', palette: WARM };
}

const RESOLVED = resolveTheme();
export const THEME_MODE: OmpThemeMode = RESOLVED.mode;
export const OMP: OmpPalette = RESOLVED.palette;
export const IS_DARK = THEME_MODE !== 'light';
