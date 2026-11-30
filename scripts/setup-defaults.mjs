#!/usr/bin/env node
// Install Oh My Claude plus its default mods (dividers, ui-themes) in one step.
// Usage: node scripts/setup-defaults.mjs
import { spawnSync } from 'node:child_process';

const REPO = process.env.OMC_REPO || 'wahaha1024/oh-my-claude';
const MARKETPLACE = 'oh-my-claude';
const PLUGINS = ['oh-my-claude', 'dividers', 'ui-themes'];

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

console.log(failed === 0
  ? '\nDone. Reload plugins (or start a new session); /hud sets the status line, /ui-theme switches themes.'
  : `\nFinished with ${failed} plugin(s) reporting an error — often "already installed"; check \`claude plugin list\`.`);
