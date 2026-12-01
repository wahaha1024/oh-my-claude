// Tool calls drawn like OMP: one `❯ command` head, a dim `│` gutter for the output,
// and a +N lines fold. The terminal draws a ToolUse row inside an inline context, so
// the tree stays Text-only (a Box there is refused: "Box inside an inline element").
// Colours come from the active theme (MD.rule / MD.bullet): the palette is unchanged.
import type { BoxProps, ElementConstructor, RenderNode, TextProps } from 'claude-code'
import { MD } from './markdown'

export type El = RenderNode
export type Table = {
  Box: ElementConstructor<BoxProps>
  Text: ElementConstructor<TextProps>
}

/** Wall time of a finished call, keyed by tool_use_id; filled by tool.call. */
const ELAPSED = new Map<string, number>()

export function recordElapsed(id: string, ms: number) {
  ELAPSED.set(id, ms)
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
}

/** The command part of a call: what stands after the ❯, one string per line. */
export function headLines(tool: string, input: unknown): string[] {
  const i = obj(input)
  const one = (label: string, v: unknown) => {
    const s = str(v)
    return s ? [`${label} ${s}`] : [label]
  }
  switch (tool) {
    case 'Bash': {
      const cmd = str(i.command)
      return cmd ? cmd.split('\n') : ['Bash']
    }
    case 'Read':
      return one('Read', i.file_path)
    case 'Write':
      return one('Write', i.file_path)
    case 'Edit':
    case 'MultiEdit':
      return one(tool, i.file_path)
    case 'NotebookEdit':
      return one('Edit', i.notebook_path)
    case 'Glob':
      return one('Glob', i.pattern)
    case 'Grep':
      return one('Grep', i.pattern)
    case 'WebFetch':
      return one('WebFetch', i.url)
    case 'WebSearch':
      return one('Search', i.query)
    case 'Task':
      return one('Task', i.description ?? i.subagent_type)
    case 'TodoWrite':
      return ['Update todos']
    default: {
      let brief = ''
      try {
        brief = JSON.stringify(input ?? {})
      } catch (err) {
        void err
      }
      if (brief.length > 120) brief = `${brief.slice(0, 117)}...`
      return brief ? [`${tool} ${brief}`] : [tool]
    }
  }
}

/** Lines of output a call produced, tool-aware. Empty when there is nothing worth drawing. */
export function bodyLines(tool: string, input: unknown, output: unknown): string[] {
  // A failed call hands the model's error text as a plain string; keep every line.
  if (typeof output === 'string') {
    // The engine prefixes failures with "Error: Exit code N"; the card shows that as a tag.
    return output.split('\n').filter(line => line.length > 0 && !/^Error: Exit code \d+$/.test(line))
  }
  if (!output || typeof output !== 'object') return []
  const o = obj(output)
  if (typeof o.stdout === 'string' || typeof o.stderr === 'string') {
    const text = [str(o.stdout), str(o.stderr)].filter(Boolean).join('')
    return text.split('\n').filter(line => line.length > 0)
  }
  switch (tool) {
    case 'Write': {
      const content = str(obj(input).content)
      const n = content ? content.split('\n').length : 0
      const path = str(o.filePath ?? o.file_path ?? obj(input).file_path)
      return [n ? `Wrote ${n} lines to ${path}` : `Wrote ${path}`]
    }
    case 'Read':
      return []
    case 'Edit':
    case 'MultiEdit':
      return ['Applied edits']
    case 'TodoWrite':
      return []
    default: {
      if (typeof o.content === 'string') return str(o.content).split('\n').filter(Boolean)
      if (typeof o.message === 'string') return str(o.message).split('\n').filter(Boolean)
      return []
    }
  }
}

/** Non-zero exit code carried in a failed call's output, or null. */
function exitCodeOf(output: unknown): number | null {
  const text =
    typeof output === 'string'
      ? output
      : [str(obj(output).stdout), str(obj(output).stderr)].join('')
  const m = /(?:^|\n)Error: Exit code (\d+)/.exec(text)
  return m ? Number(m[1]) : null
}

/** Inline `node -e` / `python -c` style script in a command; multi-line heads put the code on the next lines. */
function scriptMark(heads: string[]): { mark: number; lang: string; from: number | null } | null {
  for (let i = 0; i < heads.length; i++) {
    const l = heads[i]
    let lang: string | null = null
    if (/\bnode\b[^\n]*?\s(?:-e|--eval)\b/.test(l)) lang = 'js'
    else if (/\b(?:python3?|py)\b[^\n]*?\s-c\b/.test(l)) lang = 'py'
    else if (/\bruby\b[^\n]*?\s-e\b/.test(l)) lang = 'rb'
    else if (/\bperl\b[^\n]*?\s-e\b/.test(l)) lang = 'pl'
    if (lang) return { mark: i, lang, from: i + 1 < heads.length ? i + 1 : null }
  }
  return null
}

function fmtMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`
}

export type ToolRowProps = {
  tool: string
  input: unknown
  output: unknown
  toolId: string
  isRunning: boolean
  isErrored: boolean
  isInterrupted?: boolean
  isExpanded?: boolean
}

export function ToolRow(t: Table, p: ToolRowProps, columns: number): El {
  const { Text } = t
  const total = Math.max(CARD_MIN, Math.min(columns - 2, CARD_MAX))
  return <Text>{renderCardText(p, total, Boolean(p.isExpanded))}</Text>
}

/* ------------------------------------------------------------------ *
 * OMP-style rounded card, drawn inside ToolGroup.
 * ToolGroup renders in a block context, so a Box with a round border is
 * allowed there (unlike ToolUse, which is inline and text-only).
 * ------------------------------------------------------------------ */

/** Terminal-cell width of a string (CJK / wide glyphs take two cells). */
function cellWidth(s: string): number {
  let w = 0
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0
    w +=
      cp >= 0x1100 &&
      (cp <= 0x115f ||
        cp === 0x2329 ||
        cp === 0x232a ||
        (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
        (cp >= 0xac00 && cp <= 0xd7a3) ||
        (cp >= 0xf900 && cp <= 0xfaff) ||
        (cp >= 0xfe30 && cp <= 0xfe6f) ||
        (cp >= 0xff00 && cp <= 0xff60) ||
        (cp >= 0xffe0 && cp <= 0xffe6) ||
        (cp >= 0x1f300 && cp <= 0x1f64f) ||
        (cp >= 0x1f900 && cp <= 0x1f9ff) ||
        (cp >= 0x20000 && cp <= 0x3fffd))
        ? 2
        : 1
  }
  return w
}

/** Truncate to `width` cells with an ellipsis; never wider than `width`. */
function trunc(s: string, width: number): string {
  if (width <= 0) return ''
  if (cellWidth(s) <= width) return s
  let out = ''
  let w = 0
  for (const ch of s) {
    const cw = cellWidth(ch)
    if (w + cw > width - 1) break
    out += ch
    w += cw
  }
  return `${out}…`
}

/** Left text + right-aligned tags, padded to exactly `width` cells. */
function row(line: string, tags: string[], width: number): string {
  const tag = tags.join(' · ')
  if (!tag) return trunc(line, width) + ' '.repeat(Math.max(0, width - Math.min(width, cellWidth(line))))
  const tagW = cellWidth(tag)
  if (tagW + 2 >= width) return trunc(tag, width)
  const left = trunc(line, width - tagW - 1)
  const gap = Math.max(1, width - cellWidth(left) - tagW)
  return left + ' '.repeat(gap) + tag
}

/** A `─ label ─────` rule padded to `width` cells. */
function rule(label: string, width: number): string {
  const head = label ? `─ ${label} ` : '─'
  return head + '─'.repeat(Math.max(0, width - cellWidth(head)))
}

export type CallInfo = {
  tool: string
  input: unknown
  output: unknown
  toolId: string
  isRunning?: boolean
  isErrored?: boolean
  isInterrupted?: boolean
}

/** Narrowest readable card, widest card, and the collapsed body height. */
const CARD_MIN = 46
const CARD_MAX = 118
const CARD_FOLD = 10

export function ToolCard(t: Table, call: CallInfo, columns: number, isExpanded: boolean): El {
  const { Box, Text } = t
  const inner = Math.max(CARD_MIN, Math.min(columns - 2, CARD_MAX)) - 4
  const heads = headLines(call.tool, call.input)
  const title = heads.length ? heads : [call.tool]
  const script = scriptMark(title)
  const body = bodyLines(call.tool, call.input, call.output)
  const shown = isExpanded ? body : body.slice(0, CARD_FOLD)
  const hidden = isExpanded ? 0 : Math.max(0, body.length - shown.length)
  const ms = call.isRunning ? null : (ELAPSED.get(call.toolId) ?? null)
  const timeout = obj(call.input).timeout
  const timeoutMs = typeof timeout === 'number' ? timeout : null

  const tags: string[] = []
  if (call.isErrored) tags.push('+err')
  const code = exitCodeOf(call.output)
  if (code !== null) tags.push(`exit ${code}`)
  if (call.isInterrupted) tags.push('⨯ interrupted')
  if (hidden > 0) tags.push(`↑ first ${shown.length}`)
  if (ms !== null) tags.push(fmtMs(ms))

  const foot = ms === null ? '' : `Wall: ${fmtMs(ms)}${timeoutMs ? ` · Timeout: ${timeoutMs / 1000}s` : ''}`

  return (
    <Box borderStyle="round" borderColor={MD.rule} paddingX={1} flexDirection="column">
      {title.map((line, i) => {
        const isLast = i === title.length - 1
        let lineTags = isLast ? tags : []
        if (script && script.mark === i) {
          const mark = `[${script.lang} ↓]`
          lineTags = isLast ? [mark, ...tags] : [mark]
        }
        const isScript = script !== null && script.from !== null && i >= script.from
        return (
          <Text key={`t${i}`} color={isScript ? MD.code : i === 0 && call.isErrored ? 'red' : undefined}>
            {row(line, lineTags, inner)}
          </Text>
        )
      })}
      {body.length > 0 || hidden > 0 ? (
        <Text dimColor>{rule('Output', inner)}</Text>
      ) : null}
      {shown.map((line, i) => (
        <Text key={`o${i}`} dimColor>
          {trunc(line, inner)}
        </Text>
      ))}
      {hidden > 0 ? (
        <Text dimColor>{fitPlain(`… +${hidden} lines (ctrl+o to expand)`, inner)}</Text>
      ) : null}
      {foot ? <Text dimColor>{rule(foot, inner)}</Text> : null}
    </Box>
  )
}

/** Pad a plain line to `width` cells (used for the fold hint). */
function fitPlain(s: string, width: number): string {
  return trunc(s, width) + ' '.repeat(Math.max(0, width - Math.min(width, cellWidth(s))))
}

export function ToolGroupCard(t: Table, calls: CallInfo[], columns: number, isExpanded: boolean): El {
  const { Box } = t
  return (
    <Box flexDirection="column">
      {calls.map(c => (
        <Box key={c.toolId} marginTop={0}>
          {ToolCard(t, c, columns, isExpanded)}
        </Box>
      ))}
    </Box>
  )
}

/**
 * The whole rounded card as one multi-line string, for the inline ToolUse path.
 * ToolUse cannot hold a Box, so the border is drawn with box-drawing characters.
 */
function renderCardText(call: CallInfo, total: number, isExpanded: boolean): string {
  const inner = total - 4
  const heads = headLines(call.tool, call.input)
  const title = heads.length ? heads : [call.tool]
  const script = scriptMark(title)
  const body = bodyLines(call.tool, call.input, call.output)
  const shown = isExpanded ? body : body.slice(0, CARD_FOLD)
  const hidden = isExpanded ? 0 : Math.max(0, body.length - shown.length)
  const ms = call.isRunning ? null : (ELAPSED.get(call.toolId) ?? null)
  const timeout = obj(call.input).timeout
  const timeoutMs = typeof timeout === 'number' ? timeout : null
  const tags: string[] = []
  if (call.isErrored) tags.push('+err')
  const code = exitCodeOf(call.output)
  if (code !== null) tags.push(`exit ${code}`)
  if (call.isInterrupted) tags.push('⨯ interrupted')
  if (hidden > 0) tags.push(`↑ first ${shown.length}`)
  if (ms !== null) tags.push(fmtMs(ms))
  const foot = ms === null ? '' : `Wall: ${fmtMs(ms)}${timeoutMs ? ` · Timeout: ${timeoutMs / 1000}s` : ''}`
  const bar = '─'.repeat(Math.max(0, inner + 2))
  const out: string[] = [`╭${bar}╮`]
  title.forEach((line, i) => {
    const isLast = i === title.length - 1
    let lineTags = isLast ? tags : []
    if (script && script.mark === i) {
      const mark = `[${script.lang} ↓]`
      lineTags = isLast ? [mark, ...tags] : [mark]
    }
    out.push(`│ ${row(line, lineTags, inner)} │`)
  })
  if (body.length > 0) {
    out.push(`│ ${rule('Output', inner)} │`)
    for (const line of shown) out.push(`│ ${fitPlain(line, inner)} │`)
    if (hidden > 0) out.push(`│ ${fitPlain(`… +${hidden} lines (ctrl+o to expand)`, inner)} │`)
  }
  if (foot) out.push(`│ ${rule(foot, inner)} │`)
  out.push(`╰${bar}╯`)
  return out.join('\n')
}
