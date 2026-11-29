#!/usr/bin/env node
// oh-my-claude 中文配置菜单（轻量 TUI）。用法： node scripts/config.mjs
// 读写 ~/.claude/plugins/oh-my-claude/config.json（或 $CLAUDE_CONFIG_DIR 下同名路径）。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';

const configDir = (process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude'));
const CONFIG = path.join(configDir, 'plugins', 'oh-my-claude', 'config.json');

const bool = (def) => ({ type: 'bool', def });
const enums = (def, options) => ({ type: 'enum', def, options });

// 中文菜单项：键路径 -> { 标签, 规格 }
const ITEMS = [
  ['display.showModel', '模型徽章', bool(true)],
  ['display.showEffortLevel', '思考力度', bool(true)],
  ['display.effortBrackets', '思考力度加括号', bool(false)],
  ['display.showProject', '项目路径', bool(true)],
  ['display.showSessionName', '会话名', bool(true)],
  ['display.showDuration', '会话时长', bool(true)],
  ['display.showContextBar', '上下文进度条', bool(true)],
  ['display.contextBarStyle', '上下文条样式', enums('block', ['block', 'thin'])],
  ['display.contextBarGradient', '上下文条渐变', bool(true)],
  ['display.contextValue', '上下文数值', enums('both', ['percent', 'tokens', 'remaining', 'both'])],
  ['display.showCacheHitRate', '缓存命中率', bool(true)],
  ['display.showCacheTimer', '缓存计时器', bool(true)],
  ['display.showSessionTokens', '会话 Token 明细', bool(true)],
  ['display.showCost', '会话花费', bool(true)],
  ['display.showCostRate', '花费速率($/时)', bool(true)],
  ['display.showSpeed', '输出速度', bool(true)],
  ['display.showTools', '工具活动', bool(true)],
  ['display.showAgents', '子代理', bool(true)],
  ['display.showTodos', '待办进度', bool(true)],
  ['display.separatorStyle', '分隔符样式', enums('dot', ['bar', 'dot', 'powerline'])],
  ['display.showFastMode', '快速模式指示', bool(false)],
  ['display.showSandbox', '沙箱状态指示', bool(false)],
  ['display.minimalist', '极简模式(去标签)', bool(false)],
  ['lineLayout', '布局', enums('expanded', ['expanded', 'compact'])],
];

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

const current = (key, spec) => {
  const v = getPath(cfg, key);
  return v === undefined ? spec.def : v;
};

function render() {
  console.log(`\n=== Oh My Claude 配置（中文） ===`);
  console.log(`配置文件：${CONFIG}\n`);
  ITEMS.forEach(([key, label, spec], i) => {
    const v = current(key, spec);
    console.log(`  ${String(i + 1).padStart(2)}. ${label.padEnd(16, ' ')} = ${v}`);
  });
  console.log(`\n输入序号切换该项； s 保存； q 退出（不保存）； 快捷键需回车确认。`);
}

function save() {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  fs.writeFileSync(CONFIG, `${JSON.stringify(cfg, null, 2)}\n`);
  console.log(`已保存到 ${CONFIG}`);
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

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === '--list') { render(); return; }
  if (argv[0] === '--set') {
    for (const arg of argv.slice(1)) {
      const eq = arg.indexOf('=');
      if (eq < 0) { console.error(`跳过无效项：${arg}`); continue; }
      const key = arg.slice(0, eq);
      const raw = arg.slice(eq + 1);
      const item = ITEMS.find(([k]) => k === key);
      if (!item) { console.error(`未知键：${key}`); continue; }
      const [, label, spec] = item;
      let val;
      if (spec.type === 'bool') {
        const t = raw.toLowerCase();
        val = ['1', 'true', 'on', 'yes'].includes(t) ? true : ['0', 'false', 'off', 'no'].includes(t) ? false : current(key, spec);
      } else {
        val = spec.options.includes(raw) ? raw : current(key, spec);
      }
      setPath(cfg, key, val);
      console.log(`  ${label} → ${val}`);
    }
    save();
    return;
  }
  render();
  for (;;) {
    const raw = await nextLine('> ');
    if (raw === null) { rl.close(); console.log('\n已退出（未保存）。'); return; }
    const line = raw.trim().toLowerCase();
    if (line === 'q') { rl.close(); console.log('已退出（未保存）。'); return; }
    if (line === 's') { save(); continue; }
    const n = Number(line);
    if (!Number.isInteger(n) || n < 1 || n > ITEMS.length) { console.log('无效序号。'); continue; }
    const [key, label, spec] = ITEMS[n - 1];
    const v = current(key, spec);
    let next;
    if (spec.type === 'bool') next = !v;
    else { const idx = spec.options.indexOf(v); next = spec.options[(idx + 1) % spec.options.length]; }
    setPath(cfg, key, next);
    console.log(`  ${label} → ${next}`);
  }
}

main();
