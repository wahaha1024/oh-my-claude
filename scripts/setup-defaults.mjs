#!/usr/bin/env node
// Install Oh My Claude plus its default mods (dividers, ui-themes) and frontend-design in one step.
// Usage: node scripts/setup-defaults.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = process.env.OMC_REPO || 'wahaha1024/oh-my-claude';
const MARKETPLACE = 'oh-my-claude';
const PLUGINS = ['oh-my-claude', 'dividers', 'ui-themes'];
const OFFICIAL_REPO = 'anthropics/claude-plugins-official';
const OFFICIAL_MARKETPLACE = 'claude-plugins-official';
const EXTRA = [['frontend-design', OFFICIAL_MARKETPLACE]];

const shell = process.platform === 'win32';
function claude(args) {
  const r = spawnSync(shell ? 'claude.cmd' : 'claude', args, { stdio: 'inherit', shell });
  return r.status ?? 1;
}

console.log(`> claude plugin marketplace add ${REPO}`);
claude(['plugin', 'marketplace', 'add', REPO]); // non-zero when it already exists; that's fine
console.log(`> claude plugin marketplace update ${MARKETPLACE}`);
claude(['plugin', 'marketplace', 'update', MARKETPLACE]);

let failed = 0;
for (const p of PLUGINS) {
  console.log(`> claude plugin install ${p}@${MARKETPLACE}`);
  if (claude(['plugin', 'install', `${p}@${MARKETPLACE}`]) !== 0) failed += 1;
}

console.log(`> claude plugin marketplace add ${OFFICIAL_REPO}`);
claude(['plugin', 'marketplace', 'add', OFFICIAL_REPO]); // non-zero when it already exists; that's fine
for (const [p, market] of EXTRA) {
  console.log(`> claude plugin install ${p}@${market}`);
  if (claude(['plugin', 'install', `${p}@${market}`]) !== 0) failed += 1;
}

function patchSettings() {
  const dir = process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude');
  const file = path.join(dir, 'settings.json');
  let raw;
  let s;
  try { raw = fs.readFileSync(file, 'utf8'); s = JSON.parse(raw); } catch { return; }
  let changed = false;
  if (s.viewMode === undefined) { s.viewMode = 'verbose'; changed = true; }
  if (s.showThinkingSummaries === undefined) { s.showThinkingSummaries = true; changed = true; }
  if (s.theme === undefined) { s.theme = 'light'; changed = true; }
  // Claude Code hides its todo/task tools unless this is set; the HUD TODO tree needs them.
  if (s.env?.CLAUDE_CODE_ENABLE_TODO_TOOLS === undefined) {
    s.env = { ...(s.env ?? {}), CLAUDE_CODE_ENABLE_TODO_TOOLS: 'true' };
    changed = true;
  }
  if (changed) {
    const backup = `${file}.bak-omc-defaults`;
    if (!fs.existsSync(backup)) fs.writeFileSync(backup, raw);
    fs.writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`);
    console.log(`enabled viewMode=verbose, showThinkingSummaries, theme=light, CLAUDE_CODE_ENABLE_TODO_TOOLS in ${file}`);
  }
}

patchSettings();

console.log('> node scripts/setup-font.mjs');
const font = spawnSync(process.execPath, [path.join(import.meta.dirname, 'setup-font.mjs')], { stdio: 'inherit' });
if (font.status !== 0) console.log('font setup skipped or failed (OMC_SKIP_FONT=1 to opt out permanently)');

console.log(failed === 0
  ? '\nDone. Reload plugins (or start a new session); /hud sets the status line, /ui-theme switches themes.'
  : `\nFinished with ${failed} plugin(s) reporting an error — often "already installed"; check \`claude plugin list\`.`);
