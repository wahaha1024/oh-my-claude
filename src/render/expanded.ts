import type { HudElement } from '../config.ts';
import { DEFAULT_ELEMENT_ORDER, DEFAULT_MERGE_GROUPS, DEFAULT_PROJECT_LINE_ORDER } from '../config.ts';
import type { Frame } from './frame.ts';
import { activityLine } from './activity.ts';
import { separatorLine, visibleWidth } from './ansi.ts';
import { contextLine } from './context.ts';
import { labelText, type LabelAlign } from './labels.ts';
import { addedDirsLine, cacheHitRateLine, environmentLine, memoryLine, promptCacheLine, sessionTimeLine } from './lines.ts';
import { orderParts } from './order.ts';
import {
  advisorPart, authPart, cacheTimerPart, compactionsPart, costPart, customLinePart, durationPart, extraPart, fastModePart,
  modelBadge, phasePart, padSegment, projectParts, sandboxPart, sessionNamePart, sessionTokensSummary, separator, speedPart, versionPart, type Part,
} from './parts.ts';
import { usageParts } from './usage.ts';
import { gitFilesLine } from './vcs.ts';
import { t } from '../i18n/index.ts';

import { bgAnsi } from './colors.ts';
import { IS_DARK } from './omp-palette.ts';

const ACTIVITY = new Set<HudElement>(['tools', 'skills', 'mcp', 'agents', 'todos']);

// Powerline block backgrounds: unified low-saturation tones (light pastel greys / dark muted greys).
const BG_LIGHT = ['#e6e6ea', '#e3e9e8', '#e9e8e0', '#ece4e4', '#e2e6ee', '#e7ebe2', '#eee6e1', '#e4e8e8'];
const BG_DARK = ['#2a2a2f', '#283031', '#30302a', '#332b2b', '#272b34', '#2b3229', '#332c27', '#293032'];
const bgAt = (i: number): string => (IS_DARK ? BG_DARK : BG_LIGHT)[i % 8];
const ELEMENT_INDEX: Record<string, number> = {
  context: 0, usage: 0, cacheHitRate: 1, sessionTokens: 3, cost: 6, project: 2, addedDirs: 2,
  tools: 3, agents: 4, todos: 5, skills: 4, mcp: 4, environment: 7, sessionTime: 5,
};
const elemBg = (element: string, i: number): string => bgAt(ELEMENT_INDEX[element] ?? i);

function fgFor(bg: string): string {
  const r = parseInt(bg.slice(1, 3), 16), g = parseInt(bg.slice(3, 5), 16), b = parseInt(bg.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '\x1b[38;2;31;35;40m' : '\x1b[38;2;242;242;242m';
}

/** Solid block: strip the segment's own colours, fill with bg, a contrasting foreground, and one space of inner padding on each side. */
function withBlock(text: string, bg: string): string {
  const clean = text.replace(/\x1b\[[0-9;]*m/g, '');
  return `${bgAnsi(bg)}${fgFor(bg)}  ${clean}  \x1b[0m`;
}

/** Keep neighbouring blocks from sharing a background colour. */
function distinctBgs(desired: string[]): string[] {
  const pal = IS_DARK ? BG_DARK : BG_LIGHT;
  const out: string[] = [];
  for (let i = 0; i < desired.length; i += 1) {
    let bg = desired[i];
    if (i > 0 && bg === out[i - 1]) {
      const idx = pal.indexOf(bg);
      bg = pal[(idx + 1) % pal.length];
      if (bg === out[i - 1]) bg = pal[(idx + 2) % pal.length];
    }
    out.push(bg);
  }
  return out;
}

function arrow(prev: string, next: string): string {
  const p = parseInt(prev.slice(1), 16);
  const n = parseInt(next.slice(1), 16);
  const pr = (p >> 16) & 255, pg = (p >> 8) & 255, pb = p & 255;
  const nr = (n >> 16) & 255, ng = (n >> 8) & 255, nb = n & 255;
  const dr = Math.round(nr * 0.72), dg = Math.round(ng * 0.72), db = Math.round(nb * 0.72);
  return `\x1b[38;2;${dr};${dg};${db}m\x1b[48;2;${pr};${pg};${pb}m\x1b[0m`;
}

function powerlineJoin(parts: Array<{ text: string; bg: string }>): string {
  if (parts.length === 0) return '';
  const segs = parts.map((p) => ({ text: withBlock(p.text, p.bg), bg: p.bg }));
  let out = segs[0].text;
  for (let i = 1; i < segs.length; i += 1) out += arrow(segs[i - 1].bg, segs[i].bg) + segs[i].text;
  return out;
}

function elementOrder(f: Frame): HudElement[] {
  return f.config?.elementOrder ?? DEFAULT_ELEMENT_ORDER;
}

function projectLine(f: Frame): string | null {
  const display = f.config?.display;
  const parts: Part[] = [];
  const add = (text: string | null, key: Part['key'] = null): void => {
    if (text) parts.push({ key, text });
  };
  add(customLinePart(f, 'first'));
  if (display?.showModel !== false) add(modelBadge(f), 'model');
  for (const part of projectParts(f, 'expanded')) add(part, 'project');
  add(advisorPart(f), 'advisor');
  add(sessionNamePart(f), 'sessionName');
  add(versionPart(f), 'version');
  add(extraPart(f), 'extra');
  add(durationPart(f), 'duration');
  add(cacheTimerPart(f));
  add(fastModePart(f));
  add(sandboxPart(f));
  // Until cost is placed in elementOrder, it stays on the first line.
  if (!elementOrder(f).includes('cost')) add(costPart(f), 'cost');
  add(speedPart(f), 'speed');
  add(authPart(f), 'auth');
  add(customLinePart(f, 'last'));
  if (parts.length === 0) return null;
  const ordered = orderParts(parts, f.config?.projectLineOrder ?? DEFAULT_PROJECT_LINE_ORDER).map((text) => padSegment(f, text));
  if (f.config?.display?.powerlineBg === true && ordered.length > 1) {
    const bgs = distinctBgs(ordered.map((_, i) => bgAt(i)));
    return powerlineJoin(ordered.map((text, i) => ({ text, bg: bgs[i] })));
  }
  if (f.config?.display?.flexSpacer === true && f.width !== null && ordered.length > 1) {
    const head = ordered.slice(0, -1).join(separator(f));
    const tail = ordered[ordered.length - 1];
    const gap = f.width - visibleWidth(head) - visibleWidth(tail);
    if (gap > 1) return `${head}${' '.repeat(gap)}${tail}`;
  }
  return ordered.join(separator(f));
}

function elementLine(f: Frame, element: HudElement, align: LabelAlign = {}): string | null {
  switch (element) {
    case 'project': return projectLine(f);
    case 'addedDirs': return addedDirsLine(f);
    case 'context': return contextLine(f, align);
    case 'usage': return usageParts(f, 'expanded', align)?.join(' | ') ?? null;
    case 'promptCache': return promptCacheLine(f);
    case 'cacheHitRate': return cacheHitRateLine(f);
    case 'memory': return memoryLine(f, align);
    case 'environment': return environmentLine(f);
    case 'sessionTime': return sessionTimeLine(f);
    case 'sessionTokens': return f.config?.display?.showSessionTokens ? sessionTokensSummary(f, f.config?.display?.minimalist ? '' : labelText('label.tokens', f.config?.display?.prefixes)) : null;
    case 'cost': return costPart(f);
    default: return activityLine(f, element);
  }
}

// Pads before the first rightAlign element so the rest of the row sits flush right;
// null when nothing precedes it. Callers only align rows that fit, so the gap is at least 3.
function alignRight(entries: Array<{ element: HudElement; line: string }>, rightAlign: Set<HudElement>, width: number, sep: string): string | null {
  const split = entries.findIndex(({ element }) => rightAlign.has(element));
  if (split <= 0) return null;
  const left = entries.slice(0, split).map(({ line }) => line).join(sep);
  const right = entries.slice(split).map(({ line }) => line).join(sep);
  return `${left}${' '.repeat(width - visibleWidth(left) - visibleWidth(right))}${right}`;
}

interface Row {
  line: string;
  activity: boolean;
}

/** Appends the latest turn's phase marker to the context row, e.g. `◕‿◕ THINKING 583ch → ANSWER`. */
function withPhase(f: Frame, line: string, when: boolean): string {
  if (!when) return line;
  const phase = phasePart(f);
  return phase ? `${line}${separator(f)}${phase}` : line;
}

/** The expanded layout: one row per element in elementOrder, merging adjacent mergeGroups members. */
export function expandedLines(f: Frame): string[] {
  const order = elementOrder(f);
  const groups = new Map<HudElement, Set<HudElement>>();
  for (const group of f.config?.display?.mergeGroups ?? DEFAULT_MERGE_GROUPS) {
    const members = new Set(group);
    for (const element of group) if (!groups.has(element)) groups.set(element, members);
  }
  const rightAlign = new Set<HudElement>(f.config?.display?.rightAlign ?? []);

  // A visible memory bar widens the label column of the other bars so they line up.
  const memoryVisible = order.includes('memory') && f.config?.display?.showMemoryUsage === true && f.memoryUsage != null;
  const otherBarVisible = order.includes('context') || (order.includes('usage') && usageParts(f, 'expanded') !== null);
  const separateAlign: LabelAlign = memoryVisible && otherBarVisible ? { align: true, includeMemoryInWidth: true } : {};
  const stackedAlign: LabelAlign = { align: true, includeMemoryInWidth: memoryVisible };

  const rows: Row[] = [];
  const seen = new Set<HudElement>();
  for (let index = 0; index < order.length; index += 1) {
    const element = order[index];
    if (seen.has(element)) continue;

    const group = groups.get(element);
    const sequence: HudElement[] = [];
    for (let next = index; group && next < order.length && group.has(order[next]) && !seen.has(order[next]); next += 1) {
      sequence.push(order[next]);
    }

    if (sequence.length <= 1) {
      seen.add(element);
      const line = elementLine(f, element, separateAlign);
      if (line) {
        const shown = withPhase(f, line, element === 'context');
        const block = f.config?.display?.powerlineBg === true && element !== 'project' ? withBlock(shown, elemBg(element, 0)) : shown;
        rows.push({ line: block, activity: ACTIVITY.has(element) });
      }
      continue;
    }

    index += sequence.length - 1;
    sequence.forEach((member) => seen.add(member));
    // Memory only widens this row's labels when its own bar is on a separate row.
    const groupAlign = memoryVisible && !sequence.includes('memory') ? separateAlign : {};
    const entries = sequence
      .map((member) => ({ element: member, line: elementLine(f, member, groupAlign) }))
      .filter((entry): entry is { element: HudElement; line: string } => !!entry.line);

    if (entries.length === 1) {
      const [{ element: only, line }] = entries;
      const single = elementLine(f, only, separateAlign) ?? line;
      const shown = withPhase(f, single, only === 'context');
      const block = f.config?.display?.powerlineBg === true && only !== 'project' ? withBlock(shown, elemBg(only, 0)) : shown;
      rows.push({ line: block, activity: ACTIVITY.has(only) });
      continue;
    }
    if (entries.length === 0) continue;

    const padded = entries.map((entry) => ({ ...entry, line: padSegment(f, entry.line) }));
    entries.splice(0, entries.length, ...padded);
    const hasContext = entries.some(({ element: member }) => member === 'context');
    if (f.config?.display?.powerlineBg === true) {
      const bgs = distinctBgs(entries.map(({ element }, i) => elemBg(element, i)));
      const segs = entries.map(({ element, line }, i) => ({ text: withPhase(f, line, element === 'context'), bg: bgs[i] }));
      rows.push({ line: powerlineJoin(segs), activity: entries.some(({ element }) => ACTIVITY.has(element)) });
      continue;
    }
    const combined = withPhase(f, entries.map(({ line }) => line).join(separator(f)), hasContext);
    if (f.width === null || visibleWidth(combined) <= f.width) {
      const aligned = f.width === null ? null : alignRight(entries, rightAlign, f.width, separator(f));
      rows.push({ line: aligned === null ? combined : withPhase(f, aligned, hasContext), activity: entries.some(({ element: member }) => ACTIVITY.has(member)) });
    } else {
      for (const { element: member, line } of entries) {
        const single = elementLine(f, member, stackedAlign) ?? line;
        rows.push({ line: withPhase(f, single, member === 'context'), activity: ACTIVITY.has(member) });
      }
    }
  }

  const lines = rows.map(({ line }) => line);
  const gitFiles = gitFilesLine(f);
  if (gitFiles) lines.push(gitFiles);
  // Until sessionTokens is placed in elementOrder, the summary keeps its own last line.
  if (!order.includes('sessionTokens')) {
    const tokens = elementLine(f, 'sessionTokens');
    if (tokens) lines.push(tokens);
  }
  const compactions = compactionsPart(f);
  if (compactions) lines.push(compactions);

  const firstActivity = rows.findIndex(({ activity }) => activity);
  if (f.config?.showSeparators && firstActivity > 0) {
    const widest = Math.max(...rows.slice(0, firstActivity).map(({ line }) => visibleWidth(line)), 20);
    lines.splice(firstActivity, 0, separatorLine(f.width ? Math.min(widest, f.width) : widest));
  }
  return lines;
}
