#!/usr/bin/env node
// oh-my-claude 中文配置菜单（轻量 TUI）。用法： node scripts/config.mjs
// 读写 ~/.claude/plugins/oh-my-claude/config.json（或 $CLAUDE_CONFIG_DIR 下同名路径）。
// 非交互子命令：--list / --set / --get / --preview / --export / --import
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configDir = (process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude'));
const CONFIG = path.join(configDir, 'plugins', 'oh-my-claude', 'config.json');
const SETTINGS = path.join(configDir, 'settings.json');

const bool = (def) => ({ type: 'bool', def });
const enums = (def, options) => ({ type: 'enum', def, options });
const str = (def) => ({ type: 'string', def });
const color = (def) => ({ type: 'color', def });

// 中文菜单项：键路径 -> { 标签, 规格 }
const ITEMS = [
  ['display.showModel', '模型徽章', bool(true)],
  ['display.showEffortLevel', '思考力度', bool(true)],
  ['display.effortBrackets', '思考力度加括号', bool(false)],
  ['display.showProvider', '模型供应商', bool(false)],
  ['display.showProject', '项目路径', bool(true)],
  ['pathLevels', '路径层级', enums(1, [1, 2, 3, 'full'])],
  ['display.showSessionName', '会话名', bool(true)],
  ['display.showDuration', '会话时长', bool(true)],
  ['display.showPhase', '思考阶段指示', bool(true)],
  ['display.showContextBar', '上下文进度条', bool(true)],
  ['display.contextBarStyle', '上下文条样式', enums('block', ['block', 'thin'])],
  ['display.contextBarGradient', '上下文条渐变', bool(true)],
  ['display.contextValue', '上下文数值', enums('both', ['percent', 'tokens', 'remaining', 'both'])],
  ['display.showCacheHitRate', '缓存命中率', bool(true)],
  ['display.showCacheTimer', '缓存计时器', bool(true)],
  ['display.showPromptCache', '提示缓存过期行', bool(false)],
  ['display.showSessionTokens', '会话 Token 明细', bool(true)],
  ['display.showCost', '会话花费', bool(true)],
  ['display.showCostRate', '花费速率($/时)', bool(true)],
  ['display.showSpeed', '输出速度', bool(true)],
  ['display.showTools', '工具活动', bool(true)],
  ['display.showAgents', '子代理', bool(true)],
  ['display.showTodos', '待办进度', bool(true)],
  ['display.showCompactions', '压缩计数', bool(false)],
  ['display.minimalist', '极简模式(去标签)', bool(false)],
  ['display.powerlineBg', 'Powerline背景色', bool(false)],
  ['display.separator', '自定义分隔符字符串', str('')],
  ['display.padding', '内边距字符串', str('')],
  ['display.paddingSide', '内边距方向', enums('both', ['both', 'left', 'right'])],
  ['display.separatorStyle', '分隔符样式', enums('dot', ['bar', 'dot', 'powerline'])],
  ['display.showFastMode', '快速模式指示', bool(false)],
  ['display.showSandbox', '沙箱状态指示', bool(false)],
  ['display.showMemoryUsage', '内存用量行', bool(false)],
  ['display.timeFormat', '时间格式', enums('remaining', ['remaining', 'absolute', 'both', 'elapsed', 'elapsedAndAbsolute'])],
  ['lineLayout', '布局', enums('expanded', ['expanded', 'compact'])],
  ['statusLine.refresh' + 'Interval', '状态栏刷新间隔(ms)', enums(0, [0, 1000, 2000, 3000, 5000, 10000])],
  // colors.*：状态栏部分字段的颜色覆盖（hex / 颜色名 / 0-255）
  ['colors.model', '颜色·模型徽章', color('#ea76cb')],
  ['colors.project', '颜色·项目路径', color('#179299')],
  ['colors.gitBranch', '颜色·Git 分支', color('#04a5e5')],
  ['colors.context', '颜色·上下文', color('#7287fd')],
  ['colors.usage', '颜色·用量条', color('#209fb5')],
  ['colors.warning', '颜色·警告', color('#df8e1d')],
  ['colors.critical', '颜色·危险', color('#d20f39')],
  ['colors.label', '颜色·标签', color('#6c6f85')],
  ['colors.custom', '颜色·自定义行', color(208)],
];

const GROUPS = [
  { name: '显示内容', keys: ['display.showModel', 'display.showEffortLevel', 'display.effortBrackets', 'display.showProvider', 'display.showProject', 'pathLevels', 'display.showSessionName', 'display.showDuration', 'display.showPhase', 'display.showContextBar', 'display.contextBarStyle', 'display.contextBarGradient', 'display.contextValue', 'display.showCacheHitRate', 'display.showCacheTimer', 'display.showPromptCache', 'display.showSessionTokens', 'display.showCost', 'display.showCostRate', 'display.showSpeed', 'display.showTools', 'display.showAgents', 'display.showTodos', 'display.showCompactions'] },
  { name: '布局与样式', keys: ['lineLayout', 'statusLine.refresh' + 'Interval', 'display.separatorStyle', 'display.separator', 'display.padding', 'display.paddingSide', 'display.powerlineBg', 'display.minimalist', 'display.showFastMode', 'display.showSandbox', 'display.showMemoryUsage', 'display.timeFormat'] },
  { name: '颜色', keys: ['colors.model', 'colors.project', 'colors.gitBranch', 'colors.context', 'colors.usage', 'colors.warning', 'colors.critical', 'colors.label', 'colors.custom'] },
];

const itemOf = (key) => ITEMS.find(([k]) => k === key);

// 组件顺序（与 src/config.ts 的 ELEMENTS / DEFAULT_ELEMENT_ORDER 保持一致）
const ELEMENTS = ['project', 'addedDirs', 'context', 'usage', 'promptCache', 'cacheHitRate', 'memory', 'environment', 'tools', 'skills', 'mcp', 'agents', 'todos', 'sessionTime', 'sessionTokens', 'cost'];
const DEFAULT_ORDER = ['project', 'addedDirs', 'context', 'usage', 'cacheHitRate', 'sessionTokens', 'cost', 'sessionTime', 'tools', 'skills', 'mcp', 'agents', 'todos'];
const ELEMENT_LABELS = {
  project: '项目行', addedDirs: '附加目录', context: '上下文', usage: '用量', promptCache: '提示缓存',
  cacheHitRate: '缓存命中', memory: '内存', environment: '环境计数', tools: '工具', skills: '技能',
  mcp: 'MCP', agents: '子代理', todos: '待办', sessionTime: '会话时间', sessionTokens: 'Token 明细', cost: '花费',
};

const dispWidth = (s) => [...s].reduce((w, ch) => w + (/[⺀-鿿＀-￯]/.test(ch) ? 2 : 1), 0);
const padW = (s, n) => `${s}${' '.repeat(Math.max(0, n - dispWidth(s)))}`;
const isInteractive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY && typeof process.stdin.setRawMode === 'function');
const getPath = (obj, keyPath) => keyPath.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setPath = (obj, keyPath, value) => {
  const parts = keyPath.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  o[parts[parts.length - 1]] = value;
};

let cfg = {};
try {
  cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
} catch {
  cfg = {};
}

let settings = {};
try {
  settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
} catch {
  settings = {};
}

const isSettingsKey = (key) => key.startsWith('statusLine.');
const current = (key, spec) => {
  const v = getPath(isSettingsKey(key) ? settings : cfg, key);
  return v === undefined ? spec.def : v;
};
function putValue(key, value) {
  setPath(isSettingsKey(key) ? settings : cfg, key, value);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const COLOR_NAMES = ['dim', 'red', 'green', 'yellow', 'magenta', 'cyan', 'brightBlue', 'brightMagenta'];
function parseColor(raw, fallback) {
  const text = String(raw ?? '').trim();
  if (!text) return fallback;
  if (HEX.test(text)) return text;
  if (COLOR_NAMES.includes(text)) return text;
  const n = Number(text);
  if (Number.isInteger(n) && n >= 0 && n <= 255) return n;
  return fallback;
}

function parseValue(spec, raw, fallback) {
  if (spec.type === 'bool') {
    const t = String(raw).toLowerCase();
    if (['1', 'true', 'on', 'yes'].includes(t)) return true;
    if (['0', 'false', 'off', 'no'].includes(t)) return false;
    return fallback;
  }
  if (spec.type === 'string') return String(raw);
  if (spec.type === 'color') return parseColor(raw, fallback);
  const text = String(raw);
  const match = spec.options.find((o) => String(o) === text);
  return match === undefined ? fallback : match;
}

function render() {
  console.log(`\n=== Oh My Claude 配置（中文） ===`);
  console.log(`配置文件：${CONFIG}`);
  let n = 0;
  for (const group of GROUPS) {
    console.log(`\n[${group.name}]`);
    for (const key of group.keys) {
      const item = itemOf(key);
      if (!item) continue;
      n += 1;
      const [, label, spec] = item;
      console.log(`  ${String(n).padStart(2)}. ${label.padEnd(16, ' ')} = ${current(key, spec)}`);
    }
  }
  console.log(`\n输入序号切换该项； p 预览； e 导出； i 导入； s 保存； q 退出（不保存）。`);
}

function save() {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  fs.writeFileSync(CONFIG, `${JSON.stringify(cfg, null, 2)}\n`);
  if (settings.statusLine && 'refreshInterval' in settings.statusLine) {
    const interval = settings.statusLine?.refreshInterval;
    if (!interval) delete settings.statusLine?.['refresh' + 'Interval'];
  }
  if (Object.keys(settings).length > 0) {
    fs.writeFileSync(SETTINGS, `${JSON.stringify(settings, null, 2)}\n`);
  }
  console.log(`已保存到 ${CONFIG}`);
}

function flat(obj, prefix = '') {
  const out = {};
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return { [prefix]: obj };
  for (const [k, v] of Object.entries(obj)) {
    Object.assign(out, flat(v, prefix ? `${prefix}.${k}` : k));
  }
  return out;
}

/** Run the real HUD with a fixed sample payload so the menu shows what it changes. */
function preview() {
  const now = Date.now();
  const payload = {
    model: { id: 'claude-opus-4-5', display_name: 'Opus 5.5' },
    workspace: { current_dir: process.cwd() },
    session_name: '预览会话',
    context_window: {
      used_percentage: 45,
      context_window_size: 200000,
      current_usage: { input_tokens: 45000, output_tokens: 1200, cache_read_input_tokens: 5000, cache_creation_input_tokens: 2000 },
    },
    cost: { total_cost_usd: 0.42, total_duration_ms: 7860000, total_lines_added: 12 },
    prompt_cache: { warm: true, hit_ratio: 0.91, expires_at: Math.floor((now + 240000) / 1000) },
  };
  const env = { ...process.env, COLUMNS: process.env.COLUMNS || '100' };
  // Preview the in-memory edits, not the last saved file: give the HUD a throwaway config dir.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omc-preview-'));
  const tmpPlugin = path.join(tmp, 'plugins', 'oh-my-claude');
  fs.mkdirSync(tmpPlugin, { recursive: true });
  fs.writeFileSync(path.join(tmpPlugin, 'config.json'), `${JSON.stringify(cfg, null, 2)}\n`);
  env.CLAUDE_CONFIG_DIR = tmp;
  const run = spawnSync(process.execPath, [path.join(pluginRoot, 'hud.mjs')], {
    input: JSON.stringify(payload),
    env,
    encoding: 'utf8',
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (run.error) {
    console.error(`预览失败：${run.error.message}`);
    return;
  }
  const text = (run.stdout || '').replace(/\x1b\[[0-9;]*m/g, '');
  return text.trimEnd() || '(没有可显示的内容)';
}

function printPreview() {
  console.log('\n--- 预览 ---');
  console.log(preview());
  console.log('------------');
}

function exportConfig(file) {
  if (!file) {
    console.error('用法：--export <path>');
    return;
  }
  const out = path.resolve(file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(cfg, null, 2)}\n`);
  console.log(`已导出到 ${out}`);
}

function importConfig(file, dryRun) {
  if (!file) {
    console.error('用法：--import <path> [--dry-run]');
    return;
  }
  const from = path.resolve(file);
  let incoming;
  try {
    incoming = JSON.parse(fs.readFileSync(from, 'utf8'));
  } catch (err) {
    console.error(`读取失败：${err.message}`);
    return;
  }
  const before = flat(cfg);
  const after = flat(incoming);
  const diffs = [];
  for (const [key, value] of Object.entries(after)) {
    const old = before[key];
    if (JSON.stringify(old) !== JSON.stringify(value)) {
      diffs.push(`  ${key}: ${old === undefined ? '(未设置)' : JSON.stringify(old)} → ${JSON.stringify(value)}`);
    }
  }
  console.log(`\n导入 ${from}，差异 ${diffs.length} 项：`);
  console.log(diffs.length ? diffs.join('\n') : '  （无差异）');
  if (dryRun) {
    console.log('\n--dry-run：未写入。');
    return;
  }
  const merged = { ...cfg };
  for (const [key, value] of Object.entries(after)) setPath(merged, key, value);
  cfg = merged;
  save();
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const queue = [];
let waiter = null;
rl.on('line', (l) => { if (waiter) { const w = waiter; waiter = null; w(l); } else queue.push(l); });
rl.on('close', () => { if (waiter) { const w = waiter; waiter = null; w(null); } });
const nextLine = (prompt) => {
  process.stdout.write(prompt);
  if (queue.length) return Promise.resolve(queue.shift());
  return new Promise((resolve) => { waiter = resolve; });
};

function parseKeys(s) {
  const keys = [];
  for (let i = 0; i < s.length;) {
    if (s[i] === '\x1b' && s[i + 1] === '[') { keys.push(s.slice(i, i + 3)); i += 3; continue; }
    keys.push(s[i]);
    i += 1;
  }
  return keys;
}

/** 全屏 raw-mode 菜单：↑↓ 导航、空格/回车切换、p 预览、e 组件排序、s 保存、q 退出。 */
function runTui() {
  return new Promise((resolve) => {
    const menuKeys = GROUPS.flatMap((group) => group.keys);
    let cursor = 0;
    let sortCursor = 0;
    let view = 'menu';
    let input = null;
    let message = '';
    let previewText = '';
    let order = Array.isArray(cfg.elementOrder) ? [...cfg.elementOrder] : [...DEFAULT_ORDER];

    const draw = () => {
      const out = ['\x1b[2J\x1b[H', 'Oh My Claude 配置', `配置文件：${CONFIG}`, ''];
      if (view === 'menu') {
        out.push('↑↓ 移动 · 空格/回车 切换 · 颜色项回车输入 · p 预览 · e 组件排序 · s 保存 · q 退出', '');
        let n = 0;
        for (const group of GROUPS) {
          out.push(`[${group.name}]`);
          for (const key of group.keys) {
            const item = itemOf(key);
            if (!item) continue;
            const [, label, spec] = item;
            const selected = n === cursor;
            out.push(`${selected ? '\x1b[7m' : ''}${selected ? '❯' : ' '} ${String(n + 1).padStart(2)}. ${padW(label, 18)} = ${current(key, spec)}${selected ? '\x1b[0m' : ''}`);
            n += 1;
          }
          out.push('');
        }
      } else {
        out.push('组件排序：↑↓ 选择 · 空格 显示/隐藏 · K/J 上移/下移 · r 重置 · q 返回', '');
        ELEMENTS.forEach((element, index) => {
          const shown = order.includes(element);
          const selected = index === sortCursor;
          out.push(`${selected ? '\x1b[7m' : ''}${selected ? '❯' : ' '} ${shown ? '●' : '○'} ${padW(ELEMENT_LABELS[element] ?? element, 14)} ${element}${selected ? '\x1b[0m' : ''}`);
        });
      }
      if (previewText) out.push('', '--- 预览 ---', ...previewText.split('\n'), '------------');
      if (input) out.push('', `${itemOf(input.key)[1]}：${input.buf}█`);
      if (message) out.push('', message);
      process.stdout.write(`${out.join('\n')}\n`);
    };

    const quit = () => {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\x1b[2J\x1b[H已退出。\n');
      resolve();
    };

    const handle = (key) => {
      message = '';
      if (input) {
        if (key === '\x1b') { input = null; return; }
        if (key === '\r' || key === '\n') {
          const [, label, spec] = itemOf(input.key);
          if (input.buf.trim()) {
            const value = parseColor(input.buf, current(input.key, spec));
            putValue(input.key, value);
            message = `${label} → ${value}`;
          }
          input = null;
          return;
        }
        if (key === '\x7f') { input.buf = input.buf.slice(0, -1); return; }
        if (key >= ' ') input.buf += key;
        return;
      }
      if (view === 'menu') {
        if (key === '\x1b[A' || key === 'k') cursor = (cursor - 1 + menuKeys.length) % menuKeys.length;
        else if (key === '\x1b[B' || key === 'j') cursor = (cursor + 1) % menuKeys.length;
        else if (key === ' ' || key === '\r' || key === '\n') {
          const currentKey = menuKeys[cursor];
          const [, label, spec] = itemOf(currentKey);
          if (spec.type === 'color') { input = { key: currentKey, buf: '' }; return; }
          const value = current(currentKey, spec);
          let next;
          if (spec.type === 'bool') next = !value;
          else {
            const index = spec.options.findIndex((option) => String(option) === String(value));
            next = spec.options[(index + 1) % spec.options.length];
          }
          putValue(currentKey, next);
          message = `${label} → ${next}`;
        } else if (key === 'p') { previewText = preview(); }
        else if (key === 'e') { view = 'sort'; sortCursor = 0; }
        else if (key === 's') { save(); message = '已保存'; }
        else if (key === 'q') { quit(); return; }
      } else {
        if (key === '\x1b[A' || key === 'k') sortCursor = (sortCursor - 1 + ELEMENTS.length) % ELEMENTS.length;
        else if (key === '\x1b[B' || key === 'j') sortCursor = (sortCursor + 1) % ELEMENTS.length;
        else if (key === ' ') {
          const element = ELEMENTS[sortCursor];
          order = order.includes(element) ? order.filter((item) => item !== element) : [...order, element];
          cfg.elementOrder = order;
          message = `${ELEMENT_LABELS[element]} ${order.includes(element) ? '已显示' : '已隐藏'}`;
        } else if (key === 'K') {
          const index = order.indexOf(ELEMENTS[sortCursor]);
          if (index > 0) { [order[index - 1], order[index]] = [order[index], order[index - 1]]; cfg.elementOrder = order; }
        } else if (key === 'J') {
          const index = order.indexOf(ELEMENTS[sortCursor]);
          if (index >= 0 && index < order.length - 1) { [order[index], order[index + 1]] = [order[index + 1], order[index]]; cfg.elementOrder = order; }
        } else if (key === 'r') { order = [...DEFAULT_ORDER]; cfg.elementOrder = order; message = '已重置顺序'; }
        else if (key === 'q') { view = 'menu'; }
      }
    };

    const onData = (chunk) => {
      for (const key of parseKeys(chunk)) {
        handle(key);
        if (!process.stdin.isRaw) return;
      }
      draw();
    };

    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', onData);
    draw();
  });
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === '--list') { render(); process.exit(0); }
  if (argv[0] === '--preview') { printPreview(); process.exit(0); }
  if (argv[0] === '--export') { exportConfig(argv[1]); process.exit(0); }
  if (argv[0] === '--import') { importConfig(argv[1], argv.includes('--dry-run')); process.exit(0); }
  if (argv[0] === '--get') {
    const item = itemOf(argv[1]);
    if (!item) { console.error(`未知键：${argv[1]}`); return; }
    console.log(current(argv[1], item[2]));
    process.exit(0);
  }
  if (argv[0] === '--set') {
    for (const arg of argv.slice(1)) {
      const eq = arg.indexOf('=');
      if (eq < 0) { console.error(`跳过无效项：${arg}`); continue; }
      const key = arg.slice(0, eq);
      const raw = arg.slice(eq + 1);
      const item = itemOf(key);
      if (!item) { console.error(`未知键：${key}`); continue; }
      const [, label, spec] = item;
      const val = parseValue(spec, raw, current(key, spec));
      putValue(key, val);
      console.log(`  ${label} → ${val}`);
    }
    save();
    process.exit(0);
  }
  if (isInteractive()) { await runTui(); return; }
  render();
  const order = GROUPS.flatMap((group) => group.keys);
  for (;;) {
    const raw = await nextLine('> ');
    if (raw === null) { rl.close(); console.log('\n已退出（未保存）。'); return; }
    const line = raw.trim().toLowerCase();
    if (line === 'q') { rl.close(); console.log('已退出（未保存）。'); return; }
    if (line === 's') { save(); continue; }
    if (line === 'p') { printPreview(); continue; }
    if (line === 'e') {
      const file = (await nextLine('导出路径（JSON）：')) ?? '';
      if (file.trim()) exportConfig(file.trim());
      continue;
    }
    if (line === 'i') {
      const file = (await nextLine('导入路径（JSON）：')) ?? '';
      if (!file.trim()) continue;
      importConfig(file.trim(), true);
      const yes = await nextLine('确认导入？(y/N) ');
      if (yes !== null && yes.trim().toLowerCase() === 'y') importConfig(file.trim(), false);
      continue;
    }
    const n = Number(line);
    if (!Number.isInteger(n) || n < 1 || n > order.length) { console.log('无效序号。'); continue; }
    const key = order[n - 1];
    const [, label, spec] = itemOf(key);
    if (spec.type === 'color') {
      const next = (await nextLine(`输入 ${label} 的新值（#rrggbb / 颜色名 / 0-255，回车保留）：`)) ?? '';
      if (next.trim()) {
        const val = parseColor(next, current(key, spec));
        setPath(cfg, key, val);
        console.log(`  ${label} → ${val}`);
      }
      continue;
    }
    const v = current(key, spec);
    let next;
    if (spec.type === 'string') { console.log('  字符串项请用 --set key=value 设置'); continue; }
    if (spec.type === 'bool') next = !v;
    else { const idx = spec.options.findIndex((o) => String(o) === String(v)); next = spec.options[(idx + 1) % spec.options.length]; }
    setPath(cfg, key, next);
    console.log(`  ${label} → ${next}`);
  }
}

main();