#!/usr/bin/env node
// Install the Maple Mono NF CN font and point local terminals at it.
// Usage: node scripts/setup-font.mjs [--check] [--zip <path>]
// Env: MAPLE_FONT_URL (default: v7.9 NF-CN release), OMC_FONT_FAMILY (default: Maple Mono NF CN)
// Skipped entirely when OMC_SKIP_FONT=1 (setup-defaults.mjs honors this too).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const FAMILY = process.env.OMC_FONT_FAMILY || 'Maple Mono NF CN';
// Core RIBBI faces only: extra weights (Thin/Light/Medium/...) become separate
// GDI families on Windows and clutter the font picker. OMC_FONT_WEIGHTS=all keeps everything.
const CORE_WEIGHTS = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
const ALL_WEIGHTS = process.env.OMC_FONT_WEIGHTS === 'all';
const URL = process.env.MAPLE_FONT_URL
  || 'https://github.com/subframe7536/maple-font/releases/download/v7.9/MapleMono-NF-CN.zip';
const CHECK_ONLY = process.argv.includes('--check');
const ZIP_ARG = process.argv.includes('--zip') ? process.argv[process.argv.indexOf('--zip') + 1] : null;
const WIN = process.platform === 'win32';

const log = (m) => console.log(`[setup-font] ${m}`);
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: 'pipe', encoding: 'utf8', ...opts });

function fontInstalled() {
  if (WIN) {
    const reg = run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', '/f', 'Maple Mono NF CN']);
    return reg.status === 0;
  }
  if (process.platform === 'linux' && run('fc-list', [], { shell: true }).status === 0) {
    return run('fc-list', [], { shell: true }).stdout.includes('Maple Mono NF CN');
  }
  const macDir = path.join(os.homedir(), 'Library', 'Fonts');
  return fs.existsSync(macDir) && fs.readdirSync(macDir).some((f) => f.startsWith('MapleMono-NF-CN'));
}

function download(zipPath) {
  log(`downloading ${URL}`);
  const proxied = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  const args = ['-fLo', zipPath, '--retry', '2'];
  if (proxied) args.unshift('-x', proxied.replace(/^https?:\/\//, ''));
  const r = run('curl', [...args, URL]);
  if (r.status !== 0 || !fs.existsSync(zipPath)) throw new Error(`curl failed (${r.status}); set MAPLE_FONT_URL or place the zip manually`);
  log(`saved ${zipPath} (${Math.round(fs.statSync(zipPath).size / 1048576)} MB)`);
}

function extract(zipPath, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (WIN) {
    const p = dir.replace(/\//g, '\\');
    const r = run('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath "${zipPath}" -DestinationPath "${p}" -Force`]);
    if (r.status !== 0) throw new Error('Expand-Archive failed');
  } else {
    const r = run('unzip', ['-oq', zipPath, '-d', dir]);
    if (r.status !== 0) throw new Error('unzip failed');
  }
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.ttf'))
    .filter((f) => ALL_WEIGHTS || CORE_WEIGHTS.includes(f.replace(/^MapleMono-NF-CN-/, '').replace(/\.ttf$/i, '')));
}

function installWindows(ttfs, dir) {
  const dst = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts');
  fs.mkdirSync(dst, { recursive: true });
  const reg = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts';
  for (const f of ttfs) {
    const style = f.replace(/^MapleMono-NF-CN-/, '').replace(/\.ttf$/i, '');
    const label = style === 'Regular' ? FAMILY : `${FAMILY} ${style.replace(/(?<=[a-z])(?=[A-Z])/g, ' ')}`;
    fs.copyFileSync(path.join(dir, f), path.join(dst, f));
    run('reg', ['add', reg, '/v', `${label} (TrueType)`, '/t', 'REG_SZ', '/d', f, '/f']);
  }
  run('powershell', ['-NoProfile', '-Command',
    'Add-Type -Namespace Win32 -Name Gdi -MemberDefinition \'[DllImport("gdi32.dll", CharSet=CharSet.Unicode)] public static extern int AddFontResourceW(string f);\'; '
    + `Get-ChildItem "${dst}\\MapleMono-NF-CN-*.ttf" | ForEach-Object { [Win32.Gdi]::AddFontResourceW($_.FullName) } | Out-Null`]);
  log(`installed ${ttfs.length} fonts (user scope) to ${dst}`);
}

function installUnix(ttfs, dir) {
  const dst = process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Fonts')
    : path.join(os.homedir(), '.local', 'share', 'fonts', 'maple-nf-cn');
  fs.mkdirSync(dst, { recursive: true });
  for (const f of ttfs) fs.copyFileSync(path.join(dir, f), path.join(dst, f));
  if (process.platform === 'linux' && run('fc-cache', ['-f', dst]).status === 0) log('fc-cache refreshed');
  log(`installed ${ttfs.length} fonts to ${dst}`);
}

function patchWindowsTerminal() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'Packages');
  if (!fs.existsSync(base)) return;
  const wt = fs.readdirSync(base).find((d) => d.startsWith('Microsoft.WindowsTerminal_'));
  if (!wt) return;
  const file = path.join(base, wt, 'LocalState', 'settings.json');
  let s;
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return log(`WT settings not plain JSON, skipped (${file})`); }
  s.profiles ??= {}; s.profiles.defaults ??= {}; s.profiles.defaults.font ??= {};
  if (s.profiles.defaults.font.face === FAMILY) return log('Windows Terminal already set');
  s.profiles.defaults.font.face = FAMILY;
  fs.writeFileSync(file, `${JSON.stringify(s, null, 4)}\n`);
  log(`Windows Terminal default font -> ${FAMILY}`);
}

function patchOrca() {
  const roots = WIN
    ? [path.join(process.env.APPDATA || '', 'orca', 'profiles')]
    : [path.join(os.homedir(), '.local', 'share', 'orca', 'profiles'), path.join(os.homedir(), '.config', 'orca', 'profiles')];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root)) {
      const db = path.join(root, name, 'profile-state.db');
      if (!fs.existsSync(db)) continue;
      try {
        const con = new DatabaseSync(db);
        const row = con.prepare("select payload, revision from profile_state_documents where domain='settings'").get();
        if (!row) { con.close(); continue; }
        const d = JSON.parse(row.payload);
        if (d.terminalFontFamily === FAMILY) { con.close(); log(`Orca ${name} already set`); continue; }
        d.terminalFontFamily = FAMILY;
        const payload = JSON.stringify(d);
        con.prepare("update profile_state_documents set payload=?, revision=?, updated_at=?, content_hash=? where domain='settings'")
          .run(payload, row.revision + 1, Date.now(), sha256(payload));
        con.close();
        log(`Orca ${name} terminalFontFamily -> ${FAMILY} (restart Orca to apply; running app may overwrite)`);
      } catch (e) {
        log(`Orca ${name}: ${e.message}`);
      }
    }
  }
}

import { createHash } from 'node:crypto';
function sha256(s) { return createHash('sha256').update(s, 'utf8').digest('hex'); }

if (process.env.OMC_SKIP_FONT === '1') { log('OMC_SKIP_FONT=1, skipped'); process.exit(0); }

if (CHECK_ONLY) {
  log(fontInstalled() ? `${FAMILY}: installed` : `${FAMILY}: NOT installed`);
  process.exit(fontInstalled() ? 0 : 1);
}

if (!fontInstalled()) {
  const tmp = ZIP_ARG || path.join(os.tmpdir(), `MapleMono-NF-CN-${Date.now()}.zip`);
  if (!ZIP_ARG) download(tmp);
  if (!fs.existsSync(tmp)) throw new Error(`zip not found: ${tmp}`);
  const dir = path.join(os.tmpdir(), `MapleMono-NF-CN-extract-${process.pid}`);
  const ttfs = extract(tmp, dir);
  log(`extracted ${ttfs.length} ttf`);
  if (WIN) installWindows(ttfs, dir); else installUnix(ttfs, dir);
  if (!ZIP_ARG) fs.rmSync(tmp, { force: true });
  fs.rmSync(dir, { recursive: true, force: true });
} else {
  log(`${FAMILY} already installed`);
}

if (WIN) { patchWindowsTerminal(); patchOrca(); }
log('done');
