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

/** How many body lines a collapsed row shows before folding. */
const FOLD = 6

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
  if (typeof output === 'string') return output.split('\n').filter(line => line.length > 0)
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

export function ToolRow(t: Table, p: ToolRowProps): El {
  const { Text } = t
  const heads = headLines(p.tool, p.input)
  const body = bodyLines(p.tool, p.input, p.output)
  const shown = p.isExpanded ? body : body.slice(0, FOLD)
  const rest = p.isExpanded ? 0 : Math.max(0, body.length - shown.length)
  const ms = p.isRunning ? null : (ELAPSED.get(p.toolId) ?? null)
  const mark = p.isErrored ? '✗' : p.isInterrupted ? '⊘' : '❯'
  const markColor = p.isErrored ? 'red' : p.isInterrupted ? 'yellow' : MD.bullet

  return (
    <Text>
      <Text color={markColor}>{`${mark} `}</Text>
      {heads[0] ?? p.tool}
      {ms !== null ? <Text dimColor>{`  ${fmtMs(ms)}`}</Text> : null}
      {heads.slice(1).map((h, i) => (
        <Text key={`h${i}`} dimColor>{`\n│ and ${h}`}</Text>
      ))}
      {shown.map((l, i) => (
        <Text key={`b${i}`} dimColor>{`\n│ ${l}`}</Text>
      ))}
      {rest > 0 ? <Text dimColor>{`\n│ … +${rest} lines (ctrl+o to expand)`}</Text> : null}
    </Text>
  )
}
