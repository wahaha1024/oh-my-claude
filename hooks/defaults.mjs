// First-run defaults for Oh Me Claude style settings.
//
// A plugin installed from the marketplace never runs `install.mjs` / `scripts/setup-defaults.mjs`,
// so a new machine keeps Claude Code's stock settings: thinking stays collapsed, the todo/task
// tools stay hidden (the HUD TODO tree then has no data) and the light qingci/warm style theme is
// not selected. This hook fills the same keys the installers write, on the first session that
// loads the plugin, and only where the person has not chosen a value. settings.json is backed up
// once before the first write.

const DEFAULTS = { viewMode: 'verbose', showThinkingSummaries: true, theme: 'light' }
const TODO_ENV = 'CLAUDE_CODE_ENABLE_TODO_TOOLS'

async function configDir($) {
  const explicit = await $.env.get('CLAUDE_CONFIG_DIR')
  if (explicit) return explicit
  const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
  return home ? `${home}/.claude` : ''
}

async function ensureDefaults($) {
  const dir = await configDir($)
  if (!dir) return
  const file = `${dir}/settings.json`
  if (!(await $.fs.exists(file))) return
  const raw = await $.fs.read(file)
  let settings
  try {
    settings = JSON.parse(raw)
  } catch {
    return
  }
  if (!settings || typeof settings !== 'object') return

  let changed = false
  if (settings.viewMode === undefined) {
    settings.viewMode = DEFAULTS.viewMode
    changed = true
  }
  if (settings.showThinkingSummaries === undefined) {
    settings.showThinkingSummaries = DEFAULTS.showThinkingSummaries
    changed = true
  }
  // Light theme selects ui-themes' claude-qingci palette automatically (see mods/ui-themes).
  if (settings.theme === undefined) {
    settings.theme = DEFAULTS.theme
    changed = true
  }
  const env = settings.env && typeof settings.env === 'object' ? settings.env : {}
  if (env[TODO_ENV] === undefined) {
    settings.env = { ...env, [TODO_ENV]: 'true' }
    changed = true
  }
  if (!changed) return

  const backup = `${file}.bak-omc-defaults`
  if (!(await $.fs.exists(backup))) await $.fs.write(backup, raw)
  await $.fs.write(file, `${JSON.stringify(settings, null, 2)}\n`)
}

export const register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await ensureDefaults($)
    } catch (err) {
      void err
    }
    return next(e)
  })
}
