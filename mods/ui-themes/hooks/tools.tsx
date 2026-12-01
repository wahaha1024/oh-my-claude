// Tool calls drawn like OMP: a rounded card with a `╭─╮` frame, syntax-coloured command,
// an `├─ Output ─┤` divider, `+/-` diffs and a `╰─ elapsed ─╯` footer. The terminal draws a
// ToolUse row inside an inline context, so the tree stays Text-only (a Box there is refused:
// "Box inside an inline element"); every border is therefore a box-drawing character.
// Colours come from the active theme (MD.*); red/green are kept for error and diff meaning.
import type { BoxProps, ElementConstructor, RenderElement, RenderNode, TextProps } from 'claude-code'
import { MD } from './markdown'

export type El = RenderNode
export type Table = {
  Box: ElementConstructor<BoxProps>
  Text: ElementConstructor<TextProps>
}

type Color = string | undefined
/** A run of text with an optional colour, the unit of syntax highlighting. */
type Tok = { t: string; c?: Color }

export const MIN_TOOL_COLUMNS = 14

/** Preserve native rendering for results with structure the card does not represent. */
export function ownsResult(tool: unknown, output: unknown): boolean {
  const name = typeof tool === 'string'
    ? tool
    : tool && typeof tool === 'object'
      ? String((tool as Record<string, unknown>).name ?? (tool as Record<string, unknown>).toolName ?? '')
      : ''
  if (name === 'Write' || name === 'Edit' || name === 'MultiEdit' || name === 'TodoWrite') return true
  const o = obj(output)
  if (name === 'Bash' || typeof o.stdout === 'string' || typeof o.stderr === 'string') return true
  return typeof output === 'string'
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
}

/* ------------------------------------------------------------------ *
 * Width helpers: terminal cells, so CJK stays aligned in the frame.
 * ------------------------------------------------------------------ */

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

function tokensWidth(toks: Tok[]): number {
  let w = 0
  for (const t of toks) w += cellWidth(t.t)
  return w
}

/** Wrap coloured tokens to lines of at most `width` cells, keeping each glyph's colour. */
function wrapToks(toks: Tok[], width: number): Tok[][] {
  const cap = Math.max(1, width)
  const lines: Tok[][] = []
  let cur: Tok[] = []
  let curW = 0
  for (const tk of toks) {
    for (const ch of tk.t) {
      const w = cellWidth(ch)
      if (curW + w > cap && cur.length > 0) {
        lines.push(cur)
        cur = []
        curW = 0
      }
      const last = cur[cur.length - 1]
      if (last && last.c === tk.c) last.t += ch
      else cur.push({ t: ch, c: tk.c })
      curW += w
    }
  }
  lines.push(cur)
  return lines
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

function padTo(s: string, width: number): string {
  return s + ' '.repeat(Math.max(0, width - cellWidth(s)))
}

/** `─ label ─────` filled to `width` cells; empty label is a plain rule. */
function ruleMid(label: string, width: number): string {
  const head = label ? `─ ${label} ` : ''
  return trunc(head, width) + '─'.repeat(Math.max(0, width - cellWidth(head)))
}

/* ------------------------------------------------------------------ *
 * A tiny syntax highlighter: strings, variables, comments, keywords.
 * Good enough to colour a shell command the way OMP does, without a
 * real lexer. Colours are drawn from the theme's markdown palette.
 * ------------------------------------------------------------------ */

const KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac',
  'function', 'return', 'export', 'local', 'in', 'select', 'time', 'echo', 'printf', 'print',
  'cd', 'ls', 'mkdir', 'rm', 'rmdir', 'cp', 'mv', 'cat', 'grep', 'sed', 'awk', 'sleep', 'node',
  'python', 'python3', 'py', 'npm', 'npx', 'pnpm', 'yarn', 'git', 'curl', 'wget', 'orca', 'bash',
  'sh', 'source', 'set', 'unset', 'test', 'true', 'false', 'import', 'from', 'def', 'class',
  'const', 'let', 'var', 'await', 'async', 'function', 'new', 'this', 'try', 'catch', 'finally',
])

function highlight(line: string): Tok[] {
  const toks: Tok[] = []
  const re = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|#[^\n]*|[A-Za-z_][A-Za-z0-9_.-]*|\d+(?:\.\d+)?|\s+|[^A-Za-z0-9_\s])/g
  for (const m of line.matchAll(re)) {
    const s = m[0]
    let c: Color
    if (s.startsWith('#') && s.length > 1) c = MD.quote
    else if (s[0] === "'" || s[0] === '"' || s[0] === '`') c = MD.code
    else if (s[0] === '$') c = MD.link
    else if (KEYWORDS.has(s)) c = MD.heading
    else if (/^\d/.test(s)) c = MD.link
    toks.push(c ? { t: s, c } : { t: s })
  }
  return toks.length ? toks : [{ t: line }]
}

/** Language of an inline script in a command (`node -e`, `python -c`), else 'bash'. */
function scriptLang(title: string[]): string {
  const all = title.join('\n')
  if (/\bnode\b[^\n]*?\s(?:-e|--eval)\b/.test(all)) return 'js'
  if (/\b(?:python3?|py)\b[^\n]*?\s-c\b/.test(all)) return 'py'
  if (/\bruby\b[^\n]*?\s-e\b/.test(all)) return 'rb'
  if (/\bperl\b[^\n]*?\s-e\b/.test(all)) return 'pl'
  return 'bash'
}

/* ------------------------------------------------------------------ *
 * What a call shows: the command head lines, and its body rows.
 * ------------------------------------------------------------------ */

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
      return ['Todos']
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

type BodyRow =
  | { kind: 'line'; toks: Tok[]; dim?: boolean }
  | { kind: 'sep'; label: string; c?: Color }

/** Split text into coloured lines; a colour per line is optional (stderr, diffs). */
function textRows(text: string, c?: Color, dim = false): BodyRow[] {
  return text.replace(/\r\n/g, '\n').replace(/\n$/, '')
    .split('\n')
    .map(line => ({ kind: 'line' as const, toks: [{ t: line.replace(/\t/g, '    '), c }], dim }))
}

/** Diff between two strings, drawn as DELETION (red) then ADDITION (green) blocks. */
function diffRows(oldText: string, newText: string): BodyRow[] {
  const rows: BodyRow[] = []
  const oldLines = oldText ? oldText.split('\n') : []
  const newLines = newText ? newText.split('\n') : []
  if (oldLines.length) {
    rows.push({ kind: 'sep', label: 'DELETION', c: MD.quote })
    for (const l of oldLines) rows.push({ kind: 'line', toks: [{ t: `- ${l}`, c: 'red' }] })
  }
  if (newLines.length) {
    rows.push({ kind: 'sep', label: 'ADDITION', c: MD.quote })
    for (const l of newLines) rows.push({ kind: 'line', toks: [{ t: `+ ${l}`, c: 'green' }] })
  }
  return rows
}

function todoRows(input: unknown): BodyRow[] {
  const list = obj(input).todos
  if (!Array.isArray(list)) return []
  const rows: BodyRow[] = []
  for (const raw of list) {
    const item = obj(raw)
    const content = str(item.content)
    const status = str(item.status)
    if (status === 'completed') rows.push({ kind: 'line', toks: [{ t: `✔ ${content}`, c: 'green' }] })
    else if (status === 'in_progress') rows.push({ kind: 'line', toks: [{ t: `⏺ ${content}`, c: MD.heading }] })
    else rows.push({ kind: 'line', toks: [{ t: `☐ ${content}`, c: MD.quote }] })
  }
  return rows
}

/** Lines of output a call produced, tool-aware. Empty when there is nothing worth drawing. */
export function bodyRows(tool: string, input: unknown, output: unknown): BodyRow[] {
  // A failed call hands the model's error text as a plain string; show it in red.
  if (typeof output === 'string') {
    return textRows(
      output.split('\n').filter(line => !/^Error: Exit code \d+$/.test(line)).join('\n'),
      'red',
    )
  }
  if (!input && !output) return []
  const o = obj(output)
  const i = obj(input)
  if (tool === 'TodoWrite') return todoRows(input)
  if (tool === 'Write') {
    const content = str(i.content)
    return content ? diffRows('', content) : [{ kind: 'line', toks: [{ t: 'Wrote file', c: MD.quote }], dim: true }]
  }
  if (tool === 'Edit' || tool === 'MultiEdit') {
    if (worktreeEdits(tool, i).length) {
      const rows: BodyRow[] = []
      for (const [oldS, newS] of worktreeEdits(tool, i)) rows.push(...diffRows(oldS, newS))
      return rows
    }
    return []
  }
  if (output && typeof output === 'object' && (typeof o.stdout === 'string' || typeof o.stderr === 'string')) {
    const rows: BodyRow[] = []
    const out = str(o.stdout)
    if (out) rows.push(...textRows(out, undefined, true))
    const err = str(o.stderr)
    if (err) rows.push(...textRows(err, 'red'))
    return rows
  }
  switch (tool) {
    case 'Read':
    case 'Glob':
    case 'Grep':
    case 'WebFetch':
    case 'WebSearch':
      return []
    default: {
      if (typeof o.content === 'string') return textRows(o.content, undefined, true)
      if (typeof o.message === 'string') return textRows(o.message, undefined, true)
      return []
    }
  }
}

function worktreeEdits(tool: string, i: Record<string, unknown>): Array<[string, string]> {
  if (tool === 'MultiEdit' && Array.isArray(i.edits)) {
    return i.edits.map(e => [str(obj(e).old_string), str(obj(e).new_string)] as [string, string])
  }
  const oldS = str(i.old_string)
  const newS = str(i.new_string)
  return oldS || newS ? [[oldS, newS]] : []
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

function fmtMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`
}

export type CallInfo = {
  tool: string
  input: unknown
  output: unknown
  toolId: string
  isRunning?: boolean
  isErrored?: boolean
  isInterrupted?: boolean
  elapsedMs?: number
  wallMs?: number
}

/** Widest card and collapsed body height. */
const CARD_MAX = 118
const CARD_FOLD = 10

function contentRow(
  Text: ElementConstructor<TextProps>,
  inner: number,
  toks: Tok[],
  tags: string[],
  opts: { dim?: boolean; border: Color; bg?: string; plain?: boolean } = { border: MD.rule },
): El {
  const tag = tags.join(' · ')
  const tagW = tag ? cellWidth(tag) : 0
  const avail = inner - (tag ? tagW + 1 : 0)
  let body = toks
  if (tokensWidth(body) > avail) {
    body = [{ t: trunc(body.map(x => x.t).join(''), avail), c: body[0]?.c }]
  }
  const bodyW = tokensWidth(body)
  const pad = tag ? Math.max(1, inner - bodyW - tagW) : Math.max(0, inner - bodyW)
  const tail = ' '.repeat(pad) + (tag ? tag : '')
  if (opts.plain) {
    return (
      <Text backgroundColor={opts.bg}>
        {body.map((x, i) => (
          <Text key={`k${i}`} color={x.c} dimColor={opts.dim && !x.c} backgroundColor={opts.bg}>{x.t}</Text>
        ))}
        <Text backgroundColor={opts.bg}>{tail}</Text>
      </Text>
    )
  }
  return (
    <Text backgroundColor={opts.bg}>
      <Text color={opts.border} backgroundColor={opts.bg}>│ </Text>
      {body.map((x, i) => (
        <Text key={`k${i}`} color={x.c} dimColor={opts.dim && !x.c} backgroundColor={opts.bg}>
          {x.t}
        </Text>
      ))}
      <Text color={opts.border} backgroundColor={opts.bg}>{`${tail} │`}</Text>
    </Text>
  )
}

function sepRow(Text: ElementConstructor<TextProps>, total: number, label: string, c: Color, bg?: string, plain = false): El {
  if (plain) return <Text color={c ?? MD.rule} backgroundColor={bg}>{label ? ` ${label} ${'─'.repeat(Math.max(0, total - label.length - 3))}` : '─'.repeat(total)}</Text>
  return <Text color={c ?? MD.rule} backgroundColor={bg}>{`├${ruleMid(label, total - 2)}┤`}</Text>
}

/**
 * The whole rounded card for one call, as a sequence of Text nodes with "\n" between.
 * Text-only: safe inside the inline ToolUse context and reused verbatim by ToolGroup.
 */
function renderCard(t: Table, call: CallInfo, columns: number, isExpanded: boolean, bg?: string): RenderElement {
  const { Text } = t
  const total = Math.min(columns - 2, CARD_MAX)
  const inner = total
  const heads = headLines(call.tool, call.input)
  const title = heads.length ? heads : [call.tool]
  const lang = call.tool === 'Bash' ? scriptLang(title) : null
  const body = !call.isRunning && ownsResult(call.tool, call.output) ? bodyRows(call.tool, call.input, call.output) : []
  const shown = isExpanded ? body : body.slice(0, CARD_FOLD)
  const hidden = isExpanded ? 0 : Math.max(0, body.length - shown.length)
  const timeout = obj(call.input).timeout
  const timeoutMs = call.tool === 'Bash' && typeof timeout === 'number' && timeout > 0 ? timeout : null

  const isBash = call.tool === 'Bash'
  const mark = isBash ? '$ ' : call.isRunning ? '▶' : call.isInterrupted ? '⊘' : call.isErrored ? '✗' : '✓'
  const markColor = isBash ? MD.heading : call.isErrored ? 'red' : call.isInterrupted ? 'yellow' : call.isRunning ? MD.heading : 'green'

  const tags: string[] = []
  if (call.isErrored) tags.push('+err')
  const code = call.isErrored ? exitCodeOf(call.output) : null
  if (code !== null) tags.push(`exit ${code}`)
  if (call.isInterrupted) tags.push('⨯ interrupted')

  const nodes: El[] = []
  nodes.push(<Text color={MD.rule} backgroundColor={bg}>{'─'.repeat(total)}</Text>)

  const headRows: Tok[][] = []
  title.forEach((line, i) => {
    let toks: Tok[] = lang ? highlight(line) : [{ t: line }]
    if (i === 0) toks = [{ t: `${mark} `, c: markColor }, ...toks]
    for (const row of wrapToks(toks, inner)) headRows.push(row)
  })
  headRows.forEach((toks, i) => {
    const isLast = i === headRows.length - 1
    const tag = isLast ? tags.join(' · ') : ''
    const tagW = tag ? cellWidth(tag) : 0
    if (tag && tokensWidth(toks) + tagW + 1 <= inner) {
      nodes.push(contentRow(Text, inner, toks, tags, { border: MD.rule, bg, plain: true }))
    } else {
      nodes.push(contentRow(Text, inner, toks, [], { border: MD.rule, bg, plain: true }))
      if (tag) {
        for (const row of wrapToks([{ t: tag }], inner)) {
          const right = [{ t: ' '.repeat(inner - tokensWidth(row)) }, ...row]
          nodes.push(contentRow(Text, inner, right, [], { border: MD.rule, bg, plain: true }))
        }
      }
    }
  })

  if (shown[0] && shown[0].kind !== 'sep') {
    nodes.push(sepRow(Text, total, 'Output', MD.rule, bg, true))
  }
  for (const r of shown) {
    if (r.kind === 'sep') {
      nodes.push(sepRow(Text, total, r.label, r.c ?? MD.quote, bg, true))
      continue
    }
    const rows = isExpanded ? wrapToks(r.toks, inner) : [r.toks]
    for (const toks of rows) nodes.push(contentRow(Text, inner, toks, [], { dim: r.dim, border: MD.rule, bg, plain: true }))
  }
  if (hidden > 0) {
    const hint = trunc(`⇣ ${hidden} more · showing ${shown.length} of ${body.length} (Ctrl+O: Expand)`, inner)
    nodes.push(contentRow(Text, total, [{ t: hint }], [], { dim: true, border: MD.rule, bg, plain: true }))
  }

  const foot = [
    call.isRunning ? (call.elapsedMs === undefined ? 'Running' : `elapsed ${fmtMs(call.elapsedMs)}`)
      : call.wallMs === undefined ? '' : `Wall: ${fmtMs(call.wallMs)}`,
    timeoutMs === null ? '' : `Timeout: ${timeoutMs / 1000}s`,
  ].filter(Boolean).join(' · ')
  if (foot) nodes.push(contentRow(Text, total, [{ t: foot }], [], { dim: true, border: MD.rule, bg, plain: true }))
  nodes.push(<Text color={MD.rule} backgroundColor={bg}>{'─'.repeat(total)}</Text>)

  const out: El[] = []
  nodes.forEach((n, i) => {
    if (i) out.push('\n')
    out.push(n)
  })
  return <Text backgroundColor={bg}>{out}</Text>
}

export type ToolRowProps = CallInfo & { isExpanded?: boolean }

export function ToolRow(t: Table, p: ToolRowProps, columns: number, bg?: string): RenderElement {
  return renderCard(t, p, columns, Boolean(p.isExpanded), bg)
}


export function ToolGroupCard(t: Table, calls: CallInfo[], columns: number, isExpanded: boolean, bg?: string): RenderElement {
  const { Box } = t
  return (
    <Box flexDirection="column">
      {calls.map(c => (
        <Box key={c.toolId} backgroundColor={bg}>{renderCard(t, c, columns, isExpanded, bg)}</Box>
      ))}
    </Box>
  )
}
