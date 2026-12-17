// Tool calls drawn like OMP: a rounded card with a `╭─╮` frame, syntax-coloured command,
// an `├─ Output ─┤` divider, `+/-` diffs and a `╰─ elapsed ─╯` footer. The terminal draws a
// ToolUse row inside an inline context, so the tree stays Text-only (a Box there is refused:
// "Box inside an inline element"); every border is therefore a box-drawing character.
// Colours come from the active theme (MD.*); red/green are kept for error and diff meaning.
import type { BoxProps, ElementConstructor, RenderElement, RenderNode, TextProps } from 'claude-code'
import { MD } from './markdown'
import { FOLD } from './fold'
import { highlight, type Tok } from './syntax'

export type El = RenderNode
export type Table = {
  Box: ElementConstructor<BoxProps>
  Text: ElementConstructor<TextProps>
}

type Color = string | undefined

export const MIN_TOOL_COLUMNS = 14

function toolName(tool: unknown): string {
  return typeof tool === 'string'
    ? tool
    : tool && typeof tool === 'object'
      ? String((tool as Record<string, unknown>).name ?? (tool as Record<string, unknown>).toolName ?? '')
      : ''
}

/** Content of a text Read result (`{ type: 'text', file: { content, startLine } }`), or null. */
function readText(output: unknown): { text: string; startLine: number } | null {
  if (typeof output === 'string') return { text: output, startLine: 1 }
  const o = obj(output)
  const file = obj(o.file)
  const text = typeof file.content === 'string'
    ? file.content
    : typeof o.content === 'string'
      ? o.content
      : typeof o.result === 'string'
        ? o.result
        : null
  if (text === null) return null
  const start = typeof file.startLine === 'number' && file.startLine > 0 ? Math.floor(file.startLine) : 1
  return { text, startLine: start }
}

/** Preserve native rendering for results with structure the card does not represent. */
export function ownsResult(tool: unknown, output: unknown): boolean {
  const name = toolName(tool)
  if (name === 'Write' || name === 'Edit' || name === 'MultiEdit' || name === 'TodoWrite') return true
  if (typeof output === 'string') return true
  const o = obj(output)
  if (name === 'Bash' || typeof o.stdout === 'string' || typeof o.stderr === 'string') return true
  // Read result text folds like any other card body; images/PDF/notebooks stay native.
  if (name === 'Read') return readText(output) !== null
  if (name === 'Grep') return typeof o.content === 'string'
  if (name === 'Glob') return Array.isArray(o.filenames)
  if (name === 'WebFetch') return typeof o.content === 'string'
  return false
}

/** Plain text lines of a tool result for the folded fallback, or null for rich structures. */
export function resultLines(tool: unknown, output: unknown): string[] | null {
  if (typeof output === 'string') return output.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  const o = obj(output)
  const name = toolName(tool)
  if (typeof o.stdout === 'string' || typeof o.stderr === 'string') {
    const lines: string[] = []
    if (typeof o.stdout === 'string' && o.stdout) lines.push(...o.stdout.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n'))
    if (typeof o.stderr === 'string' && o.stderr) lines.push(...o.stderr.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n'))
    return lines
  }
  if (name === 'Read') {
    const r = readText(output)
    if (!r) return null
    return numberedLines(r.text, r.startLine).map(x => x.text)
  }
  if (typeof o.content === 'string') return o.content.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  if (name === 'Glob' && Array.isArray(o.filenames)) {
    return o.filenames.filter(x => typeof x === 'string') as string[]
  }
  if (typeof o.message === 'string') return o.message.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  return null
}

/** Read content split into lines with right-aligned line numbers from `startLine`. */
function numberedLines(text: string, startLine: number): Array<{ n: string; text: string }> {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  const width = String(startLine + lines.length - 1).length
  return lines.map((l, i) => ({
    n: String(startLine + i).padStart(width, ' '),
    text: l.replace(/\t/g, '    '),
  }))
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
 * What a call shows: the command head lines, and its body rows.
 * ------------------------------------------------------------------ */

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
  if (tool === 'Read') {
    const r = readText(output)
    if (!r) return []
    return numberedLines(r.text, r.startLine).map(line => ({
      kind: 'line' as const,
      toks: [{ t: `${line.n}  `, c: MD.quote }, { t: line.text }],
      dim: true,
    }))
  }
  if (tool === 'Grep') {
    const content = str(o.content)
    return content ? textRows(content, undefined, true) : []
  }
  if (tool === 'Glob') {
    const files = Array.isArray(o.filenames) ? (o.filenames.filter(x => typeof x === 'string') as string[]) : []
    return files.length ? textRows(files.join('\n'), undefined, true) : []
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
    case 'WebFetch':
      if (typeof o.content === 'string') return textRows(o.content, undefined, true)
      return []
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

/** Collapsed body height; theme `fold.cards` overrides it (0 = no fold). */
const CARD_FOLD = () => FOLD.cards

function contentRow(
  Text: ElementConstructor<TextProps>,
  inner: number,
  toks: Tok[],
  tags: string[],
  opts: { dim?: boolean; border: Color; bg?: string } = { border: MD.rule },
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

function sepRow(Text: ElementConstructor<TextProps>, total: number, label: string, c: Color, bg?: string): El {
  return <Text color={c ?? MD.rule} backgroundColor={bg}>{`├${ruleMid(label, total - 2)}┤`}</Text>
}

/**
 * The whole rounded card for one call, as a sequence of Text nodes with "\n" between.
 * Text-only: safe inside the inline ToolUse context and reused verbatim by ToolGroup.
 */
function renderCard(t: Table, call: CallInfo, columns: number, isExpanded: boolean, bg?: string): RenderElement {
  const { Text } = t
  const total = Math.max(10, columns - 2)
  const inner = total - 4
  const heads = headLines(call.tool, call.input)
  const title = heads.length ? heads : [call.tool]
  const lang = call.tool === 'Bash' ? scriptLang(title) : null
  const body = !call.isRunning && ownsResult(call.tool, call.output) ? bodyRows(call.tool, call.input, call.output) : []
  const limit = CARD_FOLD()
  const folded = !isExpanded && limit > 0
  const shown = folded ? body.slice(0, limit) : body
  const hidden = folded ? Math.max(0, body.length - shown.length) : 0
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
  nodes.push(<Text color={MD.rule} backgroundColor={bg}>{`╭${'─'.repeat(total - 2)}╮`}</Text>)

  const headRows: Tok[][] = []
  title.forEach((line, i) => {
    let toks: Tok[] = lang ? highlight(line, MD) : [{ t: line }]
    if (i === 0) toks = [{ t: `${mark} `, c: markColor }, ...toks]
    for (const row of wrapToks(toks, inner)) headRows.push(row)
  })
  headRows.forEach((toks, i) => {
    const isLast = i === headRows.length - 1
    const tag = isLast ? tags.join(' · ') : ''
    const tagW = tag ? cellWidth(tag) : 0
    if (tag && tokensWidth(toks) + tagW + 1 <= inner) {
      nodes.push(contentRow(Text, inner, toks, tags, { border: MD.rule, bg }))
    } else {
      nodes.push(contentRow(Text, inner, toks, [], { border: MD.rule, bg }))
      if (tag) {
        for (const row of wrapToks([{ t: tag }], inner)) {
          const right = [{ t: ' '.repeat(inner - tokensWidth(row)) }, ...row]
          nodes.push(contentRow(Text, inner, right, [], { border: MD.rule, bg }))
        }
      }
    }
  })

  if (shown[0] && shown[0].kind !== 'sep') {
    nodes.push(sepRow(Text, total, 'Output', MD.rule, bg))
  }
  for (const r of shown) {
    if (r.kind === 'sep') {
      nodes.push(sepRow(Text, total, r.label, r.c ?? MD.quote, bg))
      continue
    }
    const rows = folded ? [r.toks] : wrapToks(r.toks, inner)
    for (const toks of rows) nodes.push(contentRow(Text, inner, toks, [], { dim: r.dim, border: MD.rule, bg }))
  }
  if (hidden > 0) {
    const hint = trunc(`⇣ ${hidden} more · showing ${shown.length} of ${body.length} (Ctrl+O: Expand)`, inner)
    nodes.push(
      <Text backgroundColor={bg}>
        <Text color={MD.rule} backgroundColor={bg}>│ </Text>
        <Text dimColor backgroundColor={bg}>{padTo(hint, inner)}</Text>
        <Text color={MD.rule} backgroundColor={bg}> │</Text>
      </Text>,
    )
  }

  const foot = [
    call.isRunning ? (call.elapsedMs === undefined ? 'Running' : `elapsed ${fmtMs(call.elapsedMs)}`)
      : call.wallMs === undefined ? '' : `Wall: ${fmtMs(call.wallMs)}`,
    timeoutMs === null ? '' : `Timeout: ${timeoutMs / 1000}s`,
  ].filter(Boolean).join(' · ')
  const footerFits = !foot || cellWidth(foot) + 3 <= total - 2
  if (!footerFits) {
    for (const row of wrapToks([{ t: foot }], inner)) nodes.push(contentRow(Text, inner, row, [], { dim: true, border: MD.rule, bg }))
  }
  nodes.push(<Text color={MD.rule} backgroundColor={bg}>{`╰${ruleMid(footerFits ? foot : '', total - 2)}╯`}</Text>)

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

/**
 * Fallback drawing for a tool result the card does not own (an MCP or WebSearch result, say) when
 * the verbose view would draw it whole: the first FOLD.cards lines and a fold hint, like the
 * native default-view fold.
 */
export function FoldedResult(t: Table, tool: string, output: unknown, columns: number): RenderElement {
  const { Text } = t
  const lines = resultLines(tool, output) ?? []
  const width = Math.max(10, columns - 2)
  const limit = FOLD.cards
  const shown = limit > 0 ? lines.slice(0, limit) : lines
  const hidden = lines.length - shown.length
  const out: El[] = []
  shown.forEach((l, i) => {
    if (i) out.push('\n')
    out.push(<Text key={`r${i}`} dimColor>{trunc(l, width)}</Text>)
  })
  if (hidden > 0) {
    if (out.length) out.push('\n')
    out.push(<Text dimColor>{trunc(`… +${hidden} lines (ctrl+o to expand)`, width)}</Text>)
  }
  return <Text>{out}</Text>
}
