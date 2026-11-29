#!/usr/bin/env node
// `/omc` alias launcher. `install-alias.mjs` copies this file to
// <config dir>/scripts/omc.mjs and points <config dir>/commands/omc.md at it.
// It finds the newest installed oh-my-claude and runs its config script.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const configDir = process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude');
const root = path.join(configDir, 'plugins', 'cache', 'oh-my-claude', 'oh-my-claude');

let versions = [];
try {
  versions = fs.readdirSync(root).filter((name) => /^\d+\.\d+\.\d+/.test(name));
} catch {
  versions = [];
}
versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

if (versions.length === 0) {
  console.error(`oh-my-claude is not installed under ${root}`);
  process.exit(1);
}

const script = path.join(root, versions[versions.length - 1], 'scripts', 'config.mjs');
if (!fs.existsSync(script)) {
  console.error(`config script missing: ${script}`);
  process.exit(1);
}

const run = spawnSync(process.execPath, [script, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(run.status ?? 1);
