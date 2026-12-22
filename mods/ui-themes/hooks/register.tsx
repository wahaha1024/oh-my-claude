import type { EngineInterface, Register, Timer } from 'claude-code'

import { MD, renderMarkdown } from './markdown'
import { FOLD, applyFold } from './fold'
import type { FoldConfig } from './fold'
import { MIN_TOOL_COLUMNS, ToolGroupCard, ToolRow, FoldedResult, ownsResult, resultLines } from './tools'

// Themes live in ~/.claude/ui-themes/<name>.json and the active name in ~/.claude/ui-themes/active.
// The HUD status line reads the same files (src/render/omp-palette.ts), so /ui-theme switches the
// message boxes, reply markdown and the status line together. Built-in themes are copied there on
// first start and never overwritten; add your own by dropping a JSON file in that folder.

type Theme = {
  name: string
  prompt: { bg: string }
  reply: { bg: string }
  card?: { bg: string }
  fold?: FoldConfig
  markdown: Partial<typeof MD>
}

const theme: Theme = {
  name: 'claude-warm',
  prompt: { bg: '#4a2a1c' },
  reply: { bg: '#1a1a1a' },
  card: { bg: '#2b2536' },
  markdown: {},
}
// Fallback for themes that omit fields; load() starts every switch from this so a
// partial theme cannot inherit colours from the theme it replaces.
const defaultTheme: Theme = { name: 'claude-warm', prompt: { bg: '#4a2a1c' }, reply: { bg: '#1a1a1a' }, card: { bg: '#2b2536' }, markdown: {} }
const defaultMarkdown = { ...MD }

let dir = ''

// Windows has no HOME; the home folder is in USERPROFILE. With neither set, stop rather than
// write to the root of the current drive; the built-in theme still renders.
async function themesDir($: EngineInterface) {
  if (!dir) {
    const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
    if (!home) throw new Error('no home folder: neither HOME nor USERPROFILE is set')
    dir = `${home}/.claude/ui-themes`
  }
  return dir
}

// The Claude config dir (settings.json lives here); CLAUDE_CONFIG_DIR wins over HOME.
async function configDir($: EngineInterface) {
  const cd = await $.env.get('CLAUDE_CONFIG_DIR')
  if (cd) return cd
  const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
  if (!home) return ''
  return `${home}/.claude`
}

// Whether the session runs in the verbose transcript view (`viewMode: "verbose"`, `verbose: true`,
// or the /config Verbose output row). In that view Claude Code sets `isExpanded: true` on every
// tool row because the prop is the OR of the ctrl+o transcript and verbose; fold.verbose
// (default true) keeps long tool output folded there anyway.
let verboseView = false

async function readVerboseView($: EngineInterface): Promise<boolean> {
  try {
    const rows = await $.config.list()
    if (Array.isArray(rows)) {
      const row = rows.find(r => r.key === 'verbose')
      if (row && row.value === true) return true
    }
  } catch (err) {
    void err // no config list on an older engine: fall through to settings.json
  }
  try {
    const d = await configDir($)
    if (!d) return false
    const s = JSON.parse(await $.fs.read(`${d}/settings.json`)) as { viewMode?: unknown; verbose?: unknown }
    return s.viewMode === 'verbose' || s.verbose === true
  } catch (err) {
    void err
    return false
  }
}

// Whether a render hook should treat the row as expanded. A folded theme draw yields to
// `isExpanded` (the ctrl+o transcript) in the default view, but not in the verbose view unless the
// theme sets `fold.verbose: false`.
function expandedInView(isExpanded: boolean | undefined): boolean {
  return Boolean(isExpanded) && !(FOLD.verbose && verboseView)
}

// Light mode should get light message boxes: read the person's Claude theme setting.
// `auto` is resolved at runtime by Claude Code and never written to disk, so fall back to
// the host app's own setting when we can see it: Orca keeps light/dark in its profile-state
// DB, and its terminal theme follows that setting by default.
// Hooks modules cannot import node:sqlite, so the read goes through one short node child.
const READ_ORCA_THEME = [
  "const{DatabaseSync}=require('node:sqlite')",
  'const c=new DatabaseSync(process.argv[1],{readOnly:true})',
  'const r=c.prepare("select payload from profile_state_documents where domain=\'settings\'").get()',
  'c.close()',
  'if(!r)process.exit(3)',
  'const t=JSON.parse(r.payload).theme',
  'if(!t)process.exit(4)',
  'process.stdout.write(String(t))',
].join(';')

async function orcaThemeLight($: EngineInterface): Promise<boolean | null> {
  try {
    const data = await $.env.get('ORCA_USER_DATA_PATH')
    if (!data) return null
    for (const p of await $.fs.list(`${data}/profiles`)) {
      const db = `${data}/profiles/${p.name}/profile-state.db`
      if (!(await $.fs.exists(db))) continue
      const r = await $.process.run(['node', '-e', READ_ORCA_THEME, db], { timeoutMs: 5000 })
      if (r.exitCode !== 0) continue
      const theme = r.stdout.trim().toLowerCase()
      if (theme) return theme.includes('light')
    }
    return null
  } catch (err) {
    void err // no Orca, no node on PATH, or a locked DB: caller keeps its own default
    return null
  }
}

async function wantsLight($: EngineInterface): Promise<boolean> {
  try {
    const d = await configDir($)
    if (!d) return false
    const s = JSON.parse(await $.fs.read(`${d}/settings.json`)) as { theme?: unknown }
    const theme = typeof s.theme === 'string' ? s.theme.toLowerCase() : ''
    if (theme.includes('light')) return true
    if (theme.includes('dark')) return false
    if (theme === 'auto' || theme === '') {
      const host = await orcaThemeLight($)
      if (host !== null) return host
    }
    return false
  } catch (err) {
    void err // unreadable/invalid settings: assume dark, keep claude-warm
    return false
  }
}

// Auto themes follow the light/dark setting; any other active name is the person's own choice.
// Qingci is the light default; claude-warm-light stays selectable but is no longer auto-managed.
const AUTO_THEMES: Record<string, true> = { 'claude-warm': true, 'claude-qingci': true }

// Copy built-in themes if missing; never overwrite the person's copies.
async function seed($: EngineInterface) {
  const d = await themesDir($)
  const shipped = `${$.plugin.root}/themes`
  for (const f of await $.fs.list(shipped)) {
    if (f.name.endsWith('.json') && !(await $.fs.exists(`${d}/${f.name}`))) {
      await $.fs.write(`${d}/${f.name}`, await $.fs.read(`${shipped}/${f.name}`))
    }
  }
  if (!(await $.fs.exists(`${d}/active`))) await $.fs.write(`${d}/active`, 'claude-warm\n')
}

async function load($: EngineInterface, name?: string) {
  const d = await themesDir($)
  const active = (name ?? (await $.fs.read(`${d}/active`))).trim()
  const raw = await $.fs.read(`${d}/${active}.json`)
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    throw new Error(`theme ${active} is not valid JSON: ${String(err)}`)
  }
  const t = parsed as Theme
  let card = t.card
  if (!card?.bg) {
    const shipped = `${$.plugin.root}/themes/${active}.json`
    try {
      if (await $.fs.exists(shipped)) card = (JSON.parse(await $.fs.read(shipped)) as Theme).card
    } catch {
      // A missing or invalid shipped palette must not block the user's theme.
    }
  }
  Object.assign(theme, defaultTheme, t, { name: active, card })
  Object.assign(MD, defaultMarkdown, t.markdown)
  applyFold(t.fold)
  return active
}

async function themeNames($: EngineInterface) {
  return (await $.fs.list(await themesDir($)))
    .map(f => f.name)
    .filter(n => n.endsWith('.json'))
    .map(n => n.slice(0, -5))
    .sort()
}

async function applyTheme($: EngineInterface, name: string) {
  await load($, name)
  await $.fs.write(`${await themesDir($)}/active`, name + '\n')
  $.ui.invalidate('ui.render')
}

const PICKER = 'ui-theme-picker'

// Follows the light/dark setting: any theme outside AUTO_THEMES is the person's own choice.
async function applyAutoTheme($: EngineInterface) {
  const active = await load($)
  if (!AUTO_THEMES[active]) return
  const target = (await wantsLight($)) ? 'claude-qingci' : 'claude-warm'
  if (target === active) return
  await load($, target)
  await $.fs.write(`${await themesDir($)}/active`, target + '\n')
  $.ui.invalidate('ui.render')
}

const started = new Map<string, number>()
const finished = new Map<string, number>()
let tick: Timer | undefined

function elapsed($: EngineInterface, id: string): number {
  const now = Date.now()
  const start = started.get(id) ?? now
  started.set(id, start)
  // Only schedule the next redraw while a running card is actually drawn.
  tick ??= $.clock.after(1000, () => {
    tick = undefined
    if (started.size > 0) $.ui.invalidate('ui.render')
  })
  return Math.max(0, now - start)
}

function finish(id: string, duration: number | undefined) {
  started.delete(id)
  if (started.size === 0 && tick) {
    tick.cancel()
    tick = undefined
  }
  if (duration !== undefined && Number.isFinite(duration)) finished.set(id, duration)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await seed($)
      await applyAutoTheme($)
    } catch (err) {
      void err // best-effort: keep the built-in theme if files are missing
    }
    try {
      verboseView = await readVerboseView($)
    } catch (err) {
      void err
    }
    $.ui.invalidate('ui.render')
    await $.command.register({
      name: 'ui-theme',
      description: 'Switch the UI theme (message boxes, reply colours, status line)',
      argumentHint: '[name | next | list]',
    })
    return next(e)
  })

  // /theme and /config switch the setting mid-session; the boxes follow without a restart.
  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const res = await next(e)
    try {
      await applyAutoTheme($)
    } catch (err) {
      void err // best-effort: never block the setting on a theme switch
    }
    return res
  })

  // /config changes the transcript view mid-session; re-read it so verbose folding follows.
  on('config.set', { key: 'verbose' }, async ($, e, next) => {
    const res = await next(e)
    try {
      verboseView = await readVerboseView($)
    } catch (err) {
      void err
    }
    $.ui.invalidate('ui.render')
    return res
  })
  on('config.set', { key: 'viewMode' }, async ($, e, next) => {
    const res = await next(e)
    try {
      verboseView = await readVerboseView($)
    } catch (err) {
      void err
    }
    $.ui.invalidate('ui.render')
    return res
  })

  on('command.run', { command: 'ui-theme' }, async ($, e) => {
    try {
      const d = await themesDir($)
      const names = await themeNames($)
      const list = names.map(n => (n === theme.name ? `**${n}**` : `\`${n}\``)).join(' · ')
      let want = e.args.trim()
      if (!want) {
        // no name: open a picker the person moves through with the arrow keys
        await $.ui.open({ id: PICKER, title: 'UI theme', focus: true, closeOnEscape: true, rows: names.length + 4 })
        return {}
      }
      if (want === 'list') {
        return { text: `Theme: **${theme.name}**\n\n${list}\n\n\`/ui-theme\` to pick from a list, \`/ui-theme <name>\` to switch, \`/ui-theme next\` to cycle.\nAdd your own by copying a file in \`${d}\`.` }
      }
      if (want === 'next') want = names[(names.indexOf(theme.name) + 1) % names.length] ?? theme.name
      if (!names.includes(want)) {
        return { text: `No theme \`${want}\`. Available: ${list}` }
      }
      await applyTheme($, want)
      return { text: `Theme switched to **${want}**. The status line follows on its next refresh.` }
    } catch (err) {
      return { text: `Theme error: ${String(err)}` }
    }
  })

  // The picker: one row per theme with its description; Enter applies it, Esc closes
  on('ui.render', { component: 'Pane', requestId: PICKER }, async ($, e) => {
    const { Text } = $.ui.resolve(e)
    if (e.surface === 'mobile') {
      return <Text>Themes: {(await themeNames($)).join(', ')}. Use {'/ui-theme <name>'} to switch.</Text>
    }
    const { Box, Select } = $.ui.resolve(e)
    const d = await themesDir($)
    const options = []
    for (const n of await themeNames($)) {
      let about = ''
      try {
        const meta = JSON.parse(await $.fs.read(`${d}/${n}.json`)) as { description?: string }
        about = typeof meta.description === 'string' ? meta.description : ''
      } catch (err) {
        void err // a theme without a readable description still lists by name
      }
      options.push({ value: n, label: about ? `${n}  —  ${about}` : n })
    }
    return (
      <Box flexDirection="column" paddingX={1}>
        <Select
          key="theme"
          autoFocus
          options={options}
          value={theme.name}
          onSelect={async (value: string) => {
            await applyTheme($, value)
            await $.ui.close({ id: PICKER })
            $.ui.toast(`Theme: ${value}`)
          }}
        />
        <Text dimColor>↑/↓ to choose · Enter to apply · Esc to close</Text>
      </Box>
    )
  })

  // Your prompts: padded box in the theme's prompt colour
  on('ui.render', { component: 'UserMessage' }, ($, e, next) => {
    // skip task notifications and messages from other agents; style everything you sent (live or resumed)
    if (e.props.task || e.props.from) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" backgroundColor={theme.prompt.bg} paddingX={2} paddingY={1} marginTop={1}>
        <Text>{e.props.text}</Text>
      </Box>
    )
  })

  // Claude's replies: padded box in the theme's reply colour, markdown in theme colours
  on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
    const t = $.ui.resolve(e)
    const { Box } = t
    return (
      <Box flexDirection="column" backgroundColor={theme.reply.bg} paddingX={2} paddingY={1} marginTop={1}>
        {renderMarkdown(e.props.text, t)}
      </Box>
    )
  })

  // Seed the running timer at call start; the first render can lag seconds behind.
  on('classic.PreToolUse', (_$, e, next) => {
    if (!started.has(e.tool_use_id)) started.set(e.tool_use_id, Date.now())
    return next(e)
  })
  // Observe completion without wrapping tool execution or disabling native background runs.
  on('classic.PostToolUse', (_$, e, next) => {
    finish(e.tool_use_id, e.duration_ms)
    return next(e)
  })
  on('classic.PostToolUseFailure', (_$, e, next) => {
    finish(e.tool_use_id, e.duration_ms)
    return next(e)
  })
  on('session.end', (_$, e, next) => {
    tick?.cancel()
    tick = undefined
    started.clear()
    finished.clear()
    return next(e)
  })

  on('ui.render', { component: 'ToolUse' }, ($, e, next) => {
    const columns = e.viewport?.columns ?? 0
    if (columns < MIN_TOOL_COLUMNS || (!e.props.isRunning && !ownsResult(e.props.tool, e.props.output))) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const p = e.props
    return ToolRow({ Box, Text }, {
      tool: p.tool,
      input: p.input,
      output: p.output,
      toolId: p.tool_use_id,
      isRunning: p.isRunning,
      isErrored: p.isErrored,
      isInterrupted: p.isInterrupted,
      isExpanded: expandedInView(p.isExpanded),
      elapsedMs: p.isRunning ? elapsed($, p.tool_use_id) : undefined,
      wallMs: finished.get(p.tool_use_id),
    }, columns, theme.card?.bg ?? theme.prompt.bg)
  })

  // Leave rich, unknown and unsupported results to their native renderers; in the verbose view
  // fold text results the card does not own, so every long output starts collapsed there too.
  on('ui.render', { component: 'ToolResult' }, ($, e, next) => {
    if ((e.viewport?.columns ?? 0) < MIN_TOOL_COLUMNS) return next(e)
    if (ownsResult(e.props.tool, e.props.output)) {
      const { Text } = $.ui.resolve(e)
      return <Text></Text>
    }
    if (FOLD.verbose && verboseView && e.props.output !== undefined && !expandedInView(e.props.isExpanded)) {
      const lines = resultLines(e.props.tool, e.props.output)
      if (lines && lines.length > 0) {
        const { Box, Text } = $.ui.resolve(e)
        return FoldedResult({ Box, Text }, e.props.tool, e.props.output, e.viewport?.columns ?? 0)
      }
    }
    return next(e)
  })

  on('ui.render', { component: 'ToolGroup' }, ($, e, next) => {
    const columns = e.viewport?.columns ?? 0
    const p = e.props
    if (columns < MIN_TOOL_COLUMNS || p.calls.length === 0 || p.calls.some(c =>
      !c.tool_use_id || (!c.isRunning && !ownsResult(c.tool, c.output))
    )) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const calls = p.calls.map(c => {
      const toolId = c.tool_use_id!
      return {
        tool: c.tool,
        input: c.input,
        output: c.output,
        toolId,
        isRunning: c.isRunning,
        isErrored: c.isErrored,
        isInterrupted: c.isInterrupted,
        elapsedMs: c.isRunning ? elapsed($, toolId) : undefined,
        wallMs: finished.get(toolId),
      }
    })
    return ToolGroupCard({ Box, Text }, calls, columns, expandedInView(p.isExpanded), theme.card?.bg ?? theme.prompt.bg)
  })
}
