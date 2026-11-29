import type { HudColorOverrides } from '../config.ts';
import type { MessageKey } from '../i18n/types.ts';
import { t } from '../i18n/index.ts';
import { label } from './colors.ts';
import { textWidth } from './ansi.ts';

const BAR_LABELS: MessageKey[] = ['label.context', 'label.usage', 'label.weekly'];

export interface LabelAlign {
  align?: boolean;
  /** Count the memory label too, when its bar is on screen. */
  includeMemoryInWidth?: boolean;
}

/**
 * A label's text, with the user's per-label override from `display.prefixes`.
 * Keys drop their `label.` prefix: `label.context` reads `display.prefixes.context`.
 */
export function labelText(key: MessageKey, prefixes?: Record<string, string>): string {
  const override = prefixes?.[key.replace(/^label\./, '')];
  return override?.trim() || t(key);
}

/** A bar label, padded to the widest bar label in view when bars are stacked. */
export function barLabel(key: MessageKey, colors?: Partial<HudColorOverrides>, options: LabelAlign = {}, prefixes?: Record<string, string>): string {
  const text = labelText(key, prefixes);
  if (!options.align) return label(text, colors);
  const keys = options.includeMemoryInWidth ? [...BAR_LABELS, 'label.approxRam' as const] : BAR_LABELS;
  const pad = Math.max(...keys.map((k) => textWidth(t(k)))) - textWidth(text);
  return label(pad > 0 ? text + ' '.repeat(pad) : text, colors);
}
