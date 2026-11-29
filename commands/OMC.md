---
description: 打开 Oh My Claude 中文配置（分组菜单 / 直接设置 / 预览 / 导入导出）
argument-hint: "[留空打开菜单；或 showTools=false / 极简 / 预览 / 导出 <path> / 导入 <path>]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"*) AskUserQuestion
---

这是 Oh My Claude 的配置入口。配置脚本：`node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"`。

当前配置项与取值：

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs" --list 2>/dev/null || echo '（无法读取，请检查插件安装）'`

用户请求：$ARGUMENTS

## 执行规则

### 一、参数为空：走分组菜单

不要一次性罗列全部 40 项。按下面的流程用 AskUserQuestion 逐层询问（每次最多 4 个选项，可多轮），选完立即用 `--set` 写入，最后用 `--preview` 展示结果。

**第一问：选择配置类别**

| 选项 | 说明 |
|---|---|
| 显示内容 | 模型、会话名、时长、上下文、缓存、Token、花费、速度、工具、子代理、待办 |
| 布局与样式 | 布局、分隔符、极简模式、思考阶段、快速模式、沙箱、内存、时间格式 |
| 颜色 | 模型、项目、Git、上下文、用量、警告、危险、标签、自定义行 |
| 预览 / 导入 / 导出 | 立即预览效果、导出 JSON、导入 JSON 并预览差异 |

**第二问及以后**

- 显示内容：先分 4 小组（模型与会话 / 上下文与缓存 / Token 与花费 / 工具与待办），再问具体开关。对每个开关用「开启 / 关闭」两个选项。
- 布局与样式：布局（expanded / compact）、分隔符（dot / bar / powerline）、极简模式（开 / 关）、上下文条（block / thin / 渐变开 / 渐变关）。
- 颜色：先选字段，再给 3 个常用色 + 「自定义」（自定义时让用户输入 `#rrggbb`、颜色名或 0-255）。
- 预览 / 导入 / 导出：
  - 预览 → 直接运行 `--preview`，把输出贴给用户；
  - 导出 → 询问路径，默认 `~/oh-my-claude-config.json`，运行 `--export <path>`；
  - 导入 → 询问路径，先运行 `--import <path> --dry-run` 展示差异，用户确认后才运行 `--import <path>`（不带 dry-run）。

**写入示例**

- `/OMC 关闭工具行` → `--set display.showTools=false`
- `/OMC 极简模式` → `--set display.minimalist=true`
- `/OMC 模型颜色 #ff0000` → `--set colors.model='#ff0000'`
- 多个键可以一次传：`--set display.showTools=false display.minimalist=true`

### 二、参数直接指定：执行单步

- `预览` / `preview` → `--preview`
- `导出 <path>` → `--export <path>`
- `导入 <path>` → 先 `--import <path> --dry-run`，展示差异并等用户确认，再 `--import <path>`
- 其余（中文项或 `key=value`）→ 翻译成 `--set <key=value>`；不确定键名时先查上面的清单

### 三、收尾

- 每次 `--set` 后运行 `--preview`，让用户看到当前配置的实际渲染；
- 说明：状态栏在下次刷新即生效，无需重启；
- 需要真正全屏 TUI（↑↓/空格/回车）时，让用户在独立终端运行 `node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"`，或在本会话输入 `! node "${CLAUDE_PLUGIN_ROOT}/scripts/config.mjs"`（取决于终端是否提供 TTY）。