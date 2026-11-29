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
  think: { off: '#6e6960', minimal: '#7a7570', low: '#8a857f', medium: '#9e9a95', high: '#b8b4af', xhigh: '#e8e8ec', max: '#e8e8ec' },
};

// Theme selector — edit this one line to switch palettes (project source; per "customize in the fork").
// 'light' = light-catppuccin (reference screenshot), 'dark' = obsidian.
const THEME: string = 'light';
export const OMP: OmpPalette = THEME === 'dark' ? OBSIDIAN : LIGHT;
export const IS_DARK = THEME === 'dark';
