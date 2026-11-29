---
description: 打开 Oh My Claude 中文配置（查看/修改状态栏选项）
argument-hint: "[例如：showTools=false 或 minimalist=true；留空则列出当前配置]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"*)
---

这是 Oh My Claude 的配置入口。配置脚本：`node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"`。

当前配置项与取值（由脚本输出）：

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs" --list 2>/dev/null || echo '（无法读取，请检查插件安装）'`

用户请求：$ARGUMENTS

执行规则：
- 若 `$ARGUMENTS` 为空：把上面的中文配置项清单呈现给用户，并说明可用的键（display.showModel、display.showTools、display.minimalist、display.separatorStyle、display.contextBarStyle、display.showFastMode、display.showSandbox 等），询问要改哪一项。
- 若 `$ARGUMENTS` 指明了要改的项：把它转换为 `key=value`，运行：
  `node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs" --set <key=value>`
  例如 `/OMC 关闭工具行` → `--set display.showTools=false`；`/OMC 极简模式` → `--set display.minimalist=true`。
- 状态栏在下次刷新即生效，无需重启。
- 需要**交互式全屏菜单**时，让用户在终端执行 `npm run config`（或 `node scripts/config.mjs`）。
