#!/usr/bin/env node
// Install the `/omc` shorthand: a launcher under <config dir>/scripts/omc.mjs
// and a user command under <config dir>/commands/omc.md.
// Usage: node scripts/install-alias.mjs [--force]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const force = process.argv.includes('--force');
const configDir = process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude');

const launcherDir = path.join(configDir, 'scripts');
const launcher = path.join(launcherDir, 'omc.mjs');
const commandsDir = path.join(configDir, 'commands');
const command = path.join(commandsDir, 'omc.md');

const commandBody = `---
description: Oh My Claude 配置菜单（/omc 简写）
argument-hint: "[留空打开菜单；或 预览 / 导出 <path> / 导入 <path> / key=value]"
allowed-tools: Bash(node "${launcher}"*), AskUserQuestion
---

Oh My Claude 配置入口（\`/omc\` 简写），自动选择插件缓存中的最新版本。

当前配置：

!\`node "${launcher}" --list 2>/dev/null || echo '（无法读取，请检查插件安装）'\`

用户请求：$ARGUMENTS

## 规则

- \`$ARGUMENTS\` 为空：用 AskUserQuestion 分四类提问（显示内容 / 布局与样式 / 颜色 / 预览·导入·导出），逐层选择，选完立即 \`--set\`，最后 \`--preview\`。
- \`预览\`：运行 \`--preview\` 并贴出结果。
- \`导出 <path>\`：\`--export <path>\`。
- \`导入 <path>\`：先 \`--import <path> --dry-run\` 展示差异，确认后再 \`--import <path>\`。
- 其它（中文项或 \`key=value\`）：转换成 \`--set key=value\`，然后 \`--preview\`。
- 状态栏下次刷新生效，无需重启。
- 需要全屏键盘菜单时，在独立终端运行 \`node "${launcher}"\`。
`;

function write(file, body, mode) {
  if (fs.existsSync(file) && !force) {
    console.log(`kept existing ${file} (use --force to overwrite)`);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  if (mode) fs.chmodSync(file, mode);
  console.log(`wrote ${file}`);
}

write(launcher, fs.readFileSync(path.join(here, 'omc-alias.mjs'), 'utf8'), 0o755);
write(command, commandBody);
console.log('\n/omc is ready in the next Claude Code session.');
