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
  rate: string;
  cost: string;
  context: string;
  time: string;
  sep: string;
}

export const LIGHT: OmpPalette = {
  brand: '#8839ef',
  model: '#ea76cb',
  path: '#179299',
  sessionName: '#8839ef',
  subagents: '#8839ef',
  input: '#209fb5',
  output: '#8839ef',
  cache: '#209fb5',
  rate: '#209fb5',
  cost: '#e64553',
  context: '#7287fd',
  time: '#8839ef',
  sep: '#bcc0cc',
};

export const OBSIDIAN: OmpPalette = {
  brand: '#9d7aff',
  model: '#9d7aff',
  path: '#5cd9ff',
  sessionName: '#9d7aff',
  subagents: '#9d7aff',
  input: '#ffc942',
  output: '#5cd9ff',
  cache: '#ffc942',
  rate: '#5cd9ff',
  cost: '#ffc942',
  context: '#9e9a95',
  time: '#ffc942',
  sep: '#2b2825',
};

// Runtime theme selection: set OH_MY_CLAUDE_THEME=dark to use the Obsidian palette.
// Defaults to light-catppuccin (the reference screenshot).
const selected = (process.env.OH_MY_CLAUDE_THEME ?? 'light').toLowerCase();
export const OMP: OmpPalette = selected.startsWith('d') ? OBSIDIAN : LIGHT;
