import type { Frame } from './frame.ts';
import { coloredBar, getContextColor, label, paint, RESET } from './colors.ts';
import { OMP } from './omp-palette.ts';
import { t } from '../i18n/index.ts';
import { formatContextValue, formatTokens } from '../utils/format.ts';
import { contextUsage } from './derive.ts';
import { barLabel, type LabelAlign } from './labels.ts';

function thresholds(f: Frame) {
  return {
    warning: f.config?.display?.contextWarningThreshold,
    critical: f.config?.display?.contextCriticalThreshold,
  };
}

function hexLerp(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Green→yellow→red gradient bar across filled cells. */
function gradientContextBar(percent: number, width: number, thin: boolean): string {
  const w = Math.max(0, Math.round(width));
  const p = Math.min(100, Math.max(0, percent));
  const n = Math.round((p / 100) * w);
  const fill = thin ? '▰' : '█';
  const empty = thin ? '▱' : '░';
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const t = n <= 1 ? 0 : i / (n - 1);
    const c = t < 0.5 ? hexLerp('#40a02b', '#df8e1d', t * 2) : hexLerp('#df8e1d', '#d20f39', (t - 0.5) * 2);
    out += paint(fill, c);
  }
  return `${out}\x1b[2m${empty.repeat(w - n)}${RESET}`;
}

/** The context bar (when shown) and value, e.g. `█████░░░░░ 45%`. */
export function contextBarAndValue(f: Frame): { bar: string | null; value: string } {
  const display = f.config?.display;
  const colors = f.config?.colors;
  const context = contextUsage(f);
  const value = `${getContextColor(context.percent, colors, thresholds(f))}${formatContextValue(context, display?.contextValue ?? 'percent')}${RESET}`;
  const thin = display?.contextBarStyle === 'thin';
  const bar = display?.showContextBar !== false
    ? (display?.contextBarGradient === true
        ? gradientContextBar(context.percent, f.barWidth, thin)
        : coloredBar(context.percent, f.barWidth, { ...colors, barFilled: thin ? '▰' : colors?.barFilled, barEmpty: thin ? '▱' : colors?.barEmpty }, thresholds(f)))
    : null;
  return { bar, value };
}

/** ` (in: 12k, cache: 180k)` once context reaches the critical threshold. */
export function tokenBreakdown(f: Frame): string {
  const display = f.config?.display;
  const usage = f.stdin.context_window?.current_usage;
  if (display?.showTokenBreakdown === false || !usage) return '';
  if (contextUsage(f).percent < (display?.contextCriticalThreshold ?? 85)) return '';
  const input = formatTokens(usage.input_tokens ?? 0);
  const cache = formatTokens((usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0));
  return label(` (${t('format.in')}: ${input}, ${t('format.cache')}: ${cache})`, f.config?.colors);
}

export function contextLine(f: Frame, align: LabelAlign = {}): string {
  const { bar, value } = contextBarAndValue(f);
  const prefix = barLabel('label.context', { ...f.config?.colors, label: OMP.context }, align, f.config?.display?.prefixes);
  const head = f.config?.display?.minimalist ? '' : `${prefix} `;
  return `${head}${bar ? `${bar} ` : ''}${value}${tokenBreakdown(f)}`;
}
