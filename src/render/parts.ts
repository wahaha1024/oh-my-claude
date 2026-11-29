import type { FirstLineSegment, PathLevels } from '../config.ts';
import { DEFAULT_CONFIG } from '../config.ts';
import { formatAuthSegment } from '../auth.ts';
import { formatEffort } from '../effort.ts';
import { formatUsd } from '../cost.ts';
import { formatModelName, getProviderLabel, resolveModelName } from '../stdin.ts';
import { t } from '../i18n/index.ts';
import { formatTokens } from '../utils/format.ts';
import { getFileHref, safeHyperlink } from '../utils/hyperlinks.ts';
import { displayLabel, sanitizeDisplayText } from '../utils/sanitize.ts';
import { truncateString } from '../utils/truncate.ts';
import type { Frame, Layout } from './frame.ts';
import { custom, dim, label, model as modelColor, paint, project as projectColor } from './colors.ts';
import { labelText } from './labels.ts';
import { OMP } from './omp-palette.ts';
import { claudeCodeVersion, effort, sessionCostUsd, sessionDuration, sessionName } from './derive.ts';
import { vcsPart } from './vcs.ts';

/** A first-line part; `key` lets projectLineOrder move it, null keeps its slot. */
export interface Part {
  key: FirstLineSegment | null;
  text: string;
}

function thinkingColor(level: string): string {
  const key = level.replace(/^ultracode\((.*)\)$/, '$1').toLowerCase();
  return (OMP.think as Record<string, string>)[key] ?? OMP.model;
}

function effortSuffix(f: Frame): string {
  const display = f.config?.display;
  const info = display?.showEffortLevel ? effort(f) : null;
  if (!info) return '';
  const raw = formatEffort(info, display?.effortFormat);
  const shown = display?.effortBrackets ? `[${raw}]` : raw;
  return ` ${paint(shown, thinkingColor(info.level))}`;
}

/** Separator between segments, per display.separatorStyle. */
export function separator(f: Frame): string {
  const custom = f.config?.display?.separator;
  if (custom) {
    if (custom === '|') return ' | ';
    if (custom === ',') return ', ';
    if (custom === '-') return ' - ';
    if (custom === ' ') return ' ';
    if (custom === '' || custom === 'triangle') return '  ';
    return custom;
  }
  const s = f.config?.display?.separatorStyle;
  return s === 'dot' ? ' · ' : s === 'powerline' ? '  ' : ' │ ';
}

/** Apply display.padding around one field, per display.paddingSide. */
export function padSegment(f: Frame, text: string): string {
  const pad = f.config?.display?.padding;
  if (!pad) return text;
  const side = f.config?.display?.paddingSide ?? 'both';
  const lead = side === 'both' || side === 'left' ? pad : '';
  const trail = side === 'both' || side === 'right' ? pad : '';
  return `${lead}${text}${trail}`;
}

/** `[Opus 5.5 ◑ high | Bedrock]`, or with the provider first when showProvider is on. */
export function modelBadge(f: Frame): string {
  const display = f.config?.display;
  const name = sanitizeDisplayText(formatModelName(resolveModelName(f.stdin, f.transcript, display?.modelSource), display?.modelFormat, display?.modelOverride));
  const core = `${name}${effortSuffix(f)}`;
  const provider = getProviderLabel(f.stdin);
  let text = provider ? `${core} | ${provider}` : core;
  if (display?.showProvider) {
    const shown = display.providerName?.trim() || provider;
    text = shown ? `${shown} | ${core}` : core;
  }
  return modelColor(`\u{F0D57} [${text}]`, f.config?.colors);
}

const pathSegments = (path: string): string[] => path.split(/[/\\]/).filter(Boolean);

/** An untrusted cwd shown with the configured number of trailing segments, on POSIX and Windows. */
function formatProjectPath(cwd: string, pathLevels: PathLevels): string {
  const safe = sanitizeDisplayText(cwd);
  const segments = pathSegments(safe);
  if (pathLevels !== 'full') {
    return segments.slice(-pathLevels).join('/') || (/^[/\\]/.test(safe) ? '/' : safe);
  }
  if (/^[\\/]{2}/.test(safe)) return segments.length > 0 ? `//${segments.join('/')}` : '//';
  if (/^[A-Za-z]:[\\/]/.test(safe)) return segments.length === 1 ? `${segments[0]}/` : segments.join('/');
  if (/^[\\/]/.test(safe)) return segments.length > 0 ? `/${segments.join('/')}` : '/';
  return segments.join('/') || safe;
}

/**
 * The name of the directory Claude Code was launched in, when the shown path no
 * longer includes it: cwd left it or is pathLevels or more below it.
 */
function launchDirName(cwd: string, launchDir: unknown, pathLevels: PathLevels): string | null {
  if (pathLevels === 'full' || typeof launchDir !== 'string') return null;
  const launch = pathSegments(sanitizeDisplayText(launchDir));
  const current = pathSegments(sanitizeDisplayText(cwd));
  const inside = launch.every((segment, i) => current[i] === segment);
  if (inside && current.length - launch.length < pathLevels) return null;
  return launch.at(-1) ?? null;
}

const MAX_ADDED_DIRS = 5;
const ADDED_DIR_NAME_MAX = 24;

function addedDirNames(f: Frame): Array<{ dir: string; name: string }> {
  const dirs = f.stdin.workspace?.added_dirs;
  if (!Array.isArray(dirs)) return [];
  return dirs
    .filter((dir): dir is string => typeof dir === 'string' && dir.length > 0)
    .map((dir) => {
      const segments = pathSegments(dir);
      const name = sanitizeDisplayText(segments[segments.length - 1] ?? dir);
      return { dir, name: truncateString(name, ADDED_DIR_NAME_MAX, '…') };
    })
    .filter(({ name }) => name.length > 0);
}

/** Linked added-dir names, capped at five; `prefix` is the inline `+`. */
export function addedDirs(f: Frame, prefix: string, joiner: string): string | null {
  const dirs = addedDirNames(f);
  if (dirs.length === 0) return null;
  const shown = dirs.slice(0, MAX_ADDED_DIRS).map(({ dir, name }) => safeHyperlink(getFileHref(dir), dim(`${prefix}${name}`)));
  if (dirs.length > MAX_ADDED_DIRS) shown.push(dim(`+${dirs.length - MAX_ADDED_DIRS} more`));
  return shown.join(joiner);
}

/**
 * The project path with its VCS segment, as one part or, with
 * branchOverflow "wrap", two. Expanded links the path and inlines added dirs.
 */
export function projectParts(f: Frame, layout: Layout): string[] {
  const display = f.config?.display;
  const colors = f.config?.colors;
  let project: string | null = null;
  if (display?.showProject !== false && f.stdin.cwd) {
    const pathLevels = f.config?.pathLevels ?? 1;
    const path = formatProjectPath(f.stdin.cwd, pathLevels);
    const launch = display?.showLaunchDir ? launchDirName(f.stdin.cwd, f.stdin.workspace?.project_dir, pathLevels) : null;
    const text = projectColor(`\u{F115} ${launch ? `${launch} › ${path}` : path}`, colors);
    project = layout === 'expanded' ? safeHyperlink(getFileHref(f.stdin.cwd), text) : text;
  }
  if (layout === 'expanded' && display?.showAddedDirs !== false && (display?.addedDirsLayout ?? 'inline') === 'inline') {
    const dirs = addedDirs(f, '+', ' ');
    if (dirs) project = project ? `${project} ${dirs}` : dirs;
  }

  const vcs = vcsPart(f, layout);
  if (project && vcs) {
    const overflow = f.config.gitStatus?.branchOverflow ?? DEFAULT_CONFIG.gitStatus.branchOverflow;
    return overflow === 'wrap' ? [project, vcs] : [`${project} ${vcs}`];
  }
  return [project ?? vcs].filter((part): part is string => !!part);
}

const ADVISOR_MAX_LENGTH = 64;
const ADVISOR_ID = /^(?:claude-)?(opus|sonnet|haiku)-(\d+)-(\d+)/i;

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** `claude-opus-4-7` → `Opus 4.7`; aliases like `opus` → `Opus`. */
function prettifyAdvisorId(rawId: string): string {
  const id = rawId.trim();
  const match = id.match(ADVISOR_ID);
  if (match) return `${capitalize(match[1])} ${match[2]}.${match[3]}`;
  if (/^(opus|sonnet|haiku)$/i.test(id)) return capitalize(id);
  return id.replace(/^claude-/i, '');
}

export function advisorPart(f: Frame): string | null {
  const display = f.config?.display;
  if (display?.showAdvisor !== true) return null;
  const clean = (value: unknown): string => displayLabel(value, ADVISOR_MAX_LENGTH);
  const override = clean(display.advisorOverride);
  const name = override || clean(prettifyAdvisorId(clean(f.transcript?.advisorModel)));
  return name ? `${label(`${t('label.advisor')}:`, f.config?.colors)} ${name}` : null;
}

const labeled = (f: Frame, text: string | null | undefined): string | null => (text ? label(text, f.config?.colors) : null);

export function sessionNamePart(f: Frame): string | null {
  const name = sessionName(f);
  return f.config?.display?.showSessionName && name ? paint(`\u{F0051} ${name}`, OMP.sessionName) : null;
}

export function versionPart(f: Frame): string | null {
  const version = f.config?.display?.showClaudeCodeVersion ? claudeCodeVersion(f) : undefined;
  return labeled(f, version && `CC v${version}`);
}

export function durationPart(f: Frame): string | null {
  const duration = f.config?.display?.showDuration === true ? sessionDuration(f) : '';
  return duration ? paint(`\u{F017} ${duration}`, OMP.time) : null;
}

export function extraPart(f: Frame): string | null {
  return labeled(f, f.extraLabel);
}

/** `Cost $1.23 | Today $4.56 | Week $12.00`, one dim span. */
export function costPart(f: Frame): string | null {
  const display = f.config?.display;
  const costUsd = display?.showCost === true ? sessionCostUsd(f) : null;
  const durationMs = f.stdin.cost?.total_duration_ms ?? 0;
  const rate = display?.showCostRate === true && costUsd !== null && costUsd > 0 && durationMs > 0
    ? `${formatUsd(costUsd / (durationMs / 3_600_000))}/hr`
    : null;
  const parts = [
    costUsd !== null ? (display?.minimalist ? formatUsd(costUsd) : `${labelText('label.cost', display?.prefixes)} ${formatUsd(costUsd)}`) : null,
    rate,
    display?.showDailyCost === true && f.costTotals ? `${t('label.today')} ${formatUsd(f.costTotals.todayUsd)}` : null,
    display?.showWeeklyCost === true && f.costTotals?.weekUsd != null ? `${t('label.week')} ${formatUsd(f.costTotals.weekUsd)}` : null,
  ].filter(Boolean);
  return parts.length ? paint(parts.join(' | '), OMP.cost) : null;
}

export function speedPart(f: Frame): string | null {
  if (!f.config?.display?.showSpeed || f.outputSpeed === null) return null;
  return paint(`\u{F0E4} ${f.outputSpeed.toFixed(1)} ${t('format.tokPerSec')}`, OMP.rate);
}

export function authPart(f: Frame): string | null {
  return labeled(f, formatAuthSegment(f.authInfo, f.config?.display));
}

export function customLinePart(f: Frame, position: 'first' | 'last'): string | null {
  const display = f.config?.display;
  if (!display?.customLine || (display.customLinePosition ?? 'last') !== position) return null;
  return custom(display.customLine, f.config?.colors);
}

/** `2 CLAUDE.md`, `3 rules`, `4 MCPs`, `1 hooks`, once their total reaches environmentThreshold. */
export function configCountParts(f: Frame, mcpSuffix = ''): string[] {
  const display = f.config?.display;
  const total = f.claudeMdCount + f.rulesCount + f.mcpCount + f.hooksCount;
  if (display?.showConfigCounts !== true || total === 0 || total < (display?.environmentThreshold ?? 0)) return [];
  const colors = f.config?.colors;
  return [
    f.claudeMdCount > 0 ? label(`${f.claudeMdCount} CLAUDE.md`, colors) : null,
    f.rulesCount > 0 ? label(`${f.rulesCount} ${t('label.rules')}`, colors) : null,
    f.mcpCount > 0 ? `${label(`${f.mcpCount} MCPs`, colors)}${mcpSuffix}` : null,
    f.hooksCount > 0 ? label(`${f.hooksCount} ${t('label.hooks')}`, colors) : null,
  ].filter((part): part is string => part !== null);
}

/** `Tokens 262k (in: 6k, out: 2k, cache: 254k)` from the transcript's session totals. */
export function sessionTokensSummary(f: Frame, prefix: string): string | null {
  const tokens = f.transcript.sessionTokens;
  if (!tokens) return null;
  const total = tokens.inputTokens + tokens.outputTokens + tokens.cacheCreationTokens + tokens.cacheReadTokens;
  if (total === 0) return null;
  const parts = [
    paint(`${t('format.in')}: ${formatTokens(tokens.inputTokens)}`, OMP.input),
    paint(`${t('format.out')}: ${formatTokens(tokens.outputTokens)}`, OMP.output),
  ];
  const cache = tokens.cacheCreationTokens + tokens.cacheReadTokens;
  if (cache > 0) parts.push(paint(`${t('format.cache')}: ${formatTokens(cache)}`, OMP.cache));
  return `${paint(prefix ? `${prefix} ${formatTokens(total)}` : formatTokens(total), OMP.rate)} (${parts.join(', ')})`;
}

/** ◕‿◕ phase indicator for the latest assistant turn: thinking chars then ANSWER. */
export function phasePart(f: Frame): string | null {
  if (f.config?.display?.showPhase !== true) return null;
  const think = f.transcript.thinkingChars ?? 0;
  const answer = f.transcript.answerChars ?? 0;
  if (think <= 0 && answer <= 0) return null;
  const bits: string[] = [];
  if (think > 0) bits.push(`THINKING ${think}ch`);
  if (answer > 0) bits.push('ANSWER');
  return paint(`◕‿◕ ${bits.join(' → ')}`, answer > 0 ? OMP.phaseAnswer : OMP.phaseThink);
}

/** Fast mode indicator (payload `fast_mode`). */
export function fastModePart(f: Frame): string | null {
  if (f.config?.display?.showFastMode !== true || typeof f.fastMode !== 'boolean') return null;
  return paint(`\u{F0E7} ${f.fastMode ? 'on' : 'off'}`, f.fastMode ? OMP.rate : OMP.model);
}

/** Sandbox indicator from Claude settings' effective sandbox.enabled. */
export function sandboxPart(f: Frame): string | null {
  if (f.config?.display?.showSandbox !== true || typeof f.sandboxEnabled !== 'boolean') return null;
  return paint(`\u{F023} ${f.sandboxEnabled ? 'on' : 'off'}`, f.sandboxEnabled ? OMP.path : OMP.model);
}

/** Prompt-cache timer: HOT countdown to expires_at, HOT when warm, COLD when cold. */
export function cacheTimerPart(f: Frame): string | null {
  if (f.config?.display?.showCacheTimer !== true) return null;
  const pc = f.stdin.prompt_cache;
  if (!pc) return null;
  const glyph = '\u{F1C0}';
  if (pc.warm === false) return paint(`${glyph} COLD`, OMP.cacheTimer);
  const rawExp = typeof pc.expires_at === 'number' && Number.isFinite(pc.expires_at) ? pc.expires_at : null;
  const exp = rawExp !== null ? (rawExp < 1e12 ? rawExp * 1000 : rawExp) : null;
  if (exp !== null) {
    const total = Math.floor(Math.max(0, exp - f.now) / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return paint(`${glyph} HOT ${m > 0 ? `${m}m${s}s` : `${s}s`}`, OMP.cacheTimer);
  }
  return pc.warm === true ? paint(`${glyph} HOT`, OMP.cacheTimer) : null;
}

export function compactionsPart(f: Frame): string | null {
  const count = f.transcript.compactionCount ?? 0;
  return f.config?.display?.showCompactions === true && count > 0 ? label(`${labelText('label.compactions', f.config?.display?.prefixes)}: ${count}`, f.config?.colors) : null;
}
