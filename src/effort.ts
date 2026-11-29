import type { EffortFormatMode } from './config.ts';
import type { StdinData } from './types.ts';
import { stdinText } from './stdin.ts';

export interface EffortInfo {
  level: string;
  symbol: string;
}

// OMP's thinking marker: one brain glyph for every reasoning level, the level text carries the degree.
const THINKING_GLYPH = '\u{F0AA3}';
const SYMBOLS: Record<string, string> = {
  low: THINKING_GLYPH,
  medium: THINKING_GLYPH,
  high: THINKING_GLYPH,
  xhigh: THINKING_GLYPH,
  max: THINKING_GLYPH,
};

export function effortInfo(value: unknown): EffortInfo | null {
  const level = stdinText(value, 32)?.toLowerCase();
  return level ? { level, symbol: SYMBOLS[level] ?? '' } : null;
}

// stdin reports ultracode as an ordinary level, so the transcript marker is what
// distinguishes it; the reported level is wrapped rather than assumed.
export function resolveEffortLevel(effort: StdinData['effort'], ultracodeActive?: boolean): EffortInfo | null {
  const info = effortInfo(effort?.level);
  return info && ultracodeActive === true ? { ...info, level: `ultracode(${info.level})` } : info;
}

/** `◑ high`, `◑`, or `high`, per display.effortFormat. */
export function formatEffort(info: EffortInfo, format: EffortFormatMode | undefined): string {
  // The symbol alone can't carry the ultracode marker, so symbol mode keeps the full form.
  if (format === 'symbol' && info.symbol && !info.level.startsWith('ultracode(')) return info.symbol;
  return format === 'text' || !info.symbol ? info.level : `${info.symbol} ${info.level}`;
}
