import type { EngineInterface, Register } from 'claude-code'

import { MD, renderMarkdown } from './markdown'

// Themes live in ~/.claude/ui-themes/<name>.json and the active name in ~/.claude/ui-themes/active.
// The HUD status line reads the same files (src/render/omp-palette.ts), so /ui-theme switches the
// message boxes, reply markdown and the status line together. Built-in themes are copied there on
// first start and never overwritten; add your own by dropping a JSON file in that folder.

type Theme = {
  name: string
  prompt: { bg: string }
  reply: { bg: string }
  markdown: Partial<typeof MD>
}

const theme: Theme = {
  name: 'claude-warm',
  prompt: { bg: '#4a2a1c' },
  reply: { bg: '#1a1a1a' },
  markdown: {},
}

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

// Light mode should get light message boxes: read the person's Claude theme setting.
async function wantsLight($: EngineInterface): Promise<boolean> {
  try {
    const d = await configDir($)
    if (!d) return false
    const s = JSON.parse(await $.fs.read(`${d}/settings.json`)) as { theme?: unknown }
    return typeof s.theme === 'string' && s.theme.toLowerCase().includes('light')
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
  // Shape is the theme file contract; a malformed file throws at render, not silently.
  const t = parsed as Theme
  Object.assign(theme, t)
  Object.assign(MD, t.markdown)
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await seed($)
      const active = await load($)
      if (AUTO_THEMES[active]) {
        const target = (await wantsLight($)) ? 'claude-qingci' : 'claude-warm'
        if (target !== active) {
          await load($, target)
          await $.fs.write(`${await themesDir($)}/active`, target + '\n')
        }
      }
    } catch (err) {
      void err // best-effort: keep the built-in theme if files are missing
    }
    $.ui.invalidate('ui.render')
    await $.command.register({
      name: 'ui-theme',
      description: 'Switch the UI theme (message boxes, reply colours, status line)',
      argumentHint: '[name | next | list]',
    })
    return next(e)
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
      <Box backgroundColor={theme.prompt.bg} paddingX={2} paddingY={1} marginTop={1}>
        <Text>{e.props.text}</Text>
      </Box>
    )
  })

  // Claude's replies: padded box in the theme's reply colour, markdown in theme colours
  on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
    const t = $.ui.resolve(e)
    const { Box } = t
    return (
      <Box backgroundColor={theme.reply.bg} paddingX={2} paddingY={1} marginTop={1}>
        {renderMarkdown(e.props.text, t)}
      </Box>
    )
  })
}
