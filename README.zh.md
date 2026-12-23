[English](README.md) | 中文

# Oh My Claude

**面向 Claude Code 的 OMP 风格 HUD 状态栏、可折叠工具调用卡片、对话分隔线与统一 UI 主题套件。**

[![Version](https://img.shields.io/badge/version-0.22.35-7c6af6?style=flat-square)](https://github.com/wahaha1024/oh-my-claude/releases)
[![GitHub Stars](https://img.shields.io/github/stars/wahaha1024/oh-my-claude?style=flat-square&color=7c6af6)](https://github.com/wahaha1024/oh-my-claude/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-7c6af6?style=flat-square)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude_Code-v2.1.260%2B-7c6af6?style=flat-square)](https://docs.anthropic.com/en/docs/claude-code)

![Oh My Claude 状态栏](preview-5-2.png)

## 核心亮点

Claude Code 默认状态栏只有紧凑一行，且工具输出容易刷屏。**Oh My Claude** 将终端界面升级为清晰、统一的 OMP 风格工作区：

- **多行 / 紧凑 HUD 状态栏（`oh-my-claude`）**：Nerd Font 图标、上下文与限额进度条、提示缓存命中率与未命中原因诊断、活跃工具与子代理进度、TODO 树、Git/jj 状态、会话费用，以及全屏交互式中文配置菜单。
- **圆角工具调用卡片与统一主题（`ui-themes`）**：全宽圆角工具卡片、命令语法高亮、实时耗时与 Wall 计时、Write/Edit Diff 块、长输出与回复代码块（>12 行）自动折叠；支持 `claude-qingci`（青瓷）、`claude-warm`（暖炭）、`claude-warm-light`（暖纸）三套主题，一键同步重绘消息框、Markdown、卡片与状态栏。
- **对话流分隔线（`dividers`）**：绘制思考块边框、`FINAL ANSWER` 分隔线以及每轮统计行。
- **一键终端字体配置**：可选自动安装 [Maple Mono NF CN](https://github.com/subframe7536/maple-font)，并自动配置 Windows Terminal、Orca、Linux 与 macOS 字体。

![Oh My Claude 完整工作区预览](preview-16-9.png)

## 快速安装

### 在 Claude Code 内安装

```text
/plugin marketplace add wahaha1024/oh-my-claude
/plugin install oh-my-claude@oh-my-claude
/plugin install dividers@oh-my-claude
/plugin install ui-themes@oh-my-claude
/reload-plugins
/hud
```

`/hud` 会检查环境，征得同意后将 `statusLine` 指向本插件。

### 一键安装脚本（主插件 + 默认 Mod + 推荐配置）

在克隆后的仓库目录执行：

```bash
node scripts/setup-defaults.mjs
```

该脚本会一次安装主插件、`dividers` 与 `ui-themes`，并仅在未设置时补齐推荐默认值（`viewMode: "verbose"`、`showThinkingSummaries: true`、`theme: "light"` 搭配 `claude-qingci`、`env.CLAUDE_CODE_ENABLE_TODO_TOOLS: "true"` 以及 `statusLine.padding: 0`）。若直接从市场安装，内置的 `hooks/defaults.mjs` 会在首次会话自动补齐同样的未设置项，并将原配置备份至 `settings.json.bak-omc-defaults`。

### 终端字体（可选）

`setup-defaults.mjs` 同时会调用 `scripts/setup-font.mjs` 安装 [Maple Mono NF CN](https://github.com/subframe7536/maple-font)（首次约 160 MB）：

- **Windows**：注册核心字重 TTF 至 `%LOCALAPPDATA%\Microsoft\Windows\Fonts`，设置 Windows Terminal 默认字体，并写入 Orca `profile-state.db` 的 `terminalFontFamily`（重启 Orca 生效）。
- **Linux / macOS**：复制 TTF 至 `~/.local/share/fonts/maple-nf-cn/`（或 `~/Library/Fonts`）并刷新字体缓存。

可通过 `OMC_SKIP_FONT=1` 跳过字体安装、`OMC_FONT_FAMILY` 覆盖字体名、`OMC_FONT_WEIGHTS=all` 保留全字重，或单独运行 `node scripts/setup-font.mjs --check` / `--zip <path>`。

## 状态栏布局

**扩展布局（默认）**：

```text
󰵗 [Opus 5.5 󰪣 high] · 󰁑 auth-fix · 󰔚 12m
 Context █████░░░░░ 45% (90k/200k) · ◕‿◕ THINKING 583ch → ANSWER
 Cache hit 91.0% Miss 2/18 · Tokens 262k (in: 6k, out: 2k, cache: 254k) · Cost $1.23 | $0.56/hr
 ✓ Bash ×4 | ✓ Edit ×2 | ✓ Read ×1
 ◐ explore [haiku]: Finding the auth path (2m 15s)
 ▸ Fix authentication bug (2/5)
```

**紧凑布局（单行）**：

```text
󰗚 [Opus 5.5] █████░░░░░ 45% | 󰁑 auth-fix | 󰔚 12m |  Cache hit 91.0% | Cost $1.23
```

## 内置 Mod 与主题

### `ui-themes` — 统一主题、工具调用卡片与代码折叠

- **联动主题**：自动跟随 Claude Code 明暗模式（亮色默认 `claude-qingci` 青瓷，暗色默认 `claude-warm`，同时内置 `claude-warm-light` 暖纸）。随时可用 `/ui-theme <name>` 切换或 `/ui-theme list` 查看，切换后消息框、Markdown、工具卡片与状态栏同步变色。
- **OMP 风格工具卡片**：全宽圆角边框，带状态图标（`✓`、`▶`、`✗`、`⊘`）、语法高亮命令、右对齐错误标签（`+err`、`exit N`）、实时 `elapsed` / `Wall` 耗时、`Write`/`Edit` 增删块、`TodoWrite` 清单以及带行号的 `Read` 视图。
- **智能折叠**：默认视图与 verbose 视图下均自动折叠过长工具输出（按 `Ctrl+O` 展开）；回复中的代码块无背景框、两格缩进并在超过 12 行后折叠（保留 `/copy` 完整复制）。可在 `~/.claude/ui-themes/<name>.json` 中通过 `fold` 覆盖：

```json
{
  "fold": { "cards": 10, "code": 12, "verbose": true }
}
```

### `dividers` — 思考块与每轮统计

在对话流中绘制思考框、`FINAL ANSWER` 分隔线和每轮统计页脚（需 Claude Code `2.1.287+`）。

### 内置 Claude Code 主题

主插件同时提供 3 套强调色主题（`oh-my-claude-light`、`oh-my-claude-dark`、`oh-my-claude-warm`），可在 `/theme` 中选用。

## 配置

```text
/oh-my-claude:OMC                    # 分组菜单：显示 / 布局 / 颜色 / 预览 / 导入导出
/oh-my-claude:OMC 极简                 # 一键极简预设
/oh-my-claude:OMC 模型颜色 #ff0000     # 逐字段颜色覆盖
/oh-my-claude:OMC 预览                 # 用样例数据渲染当前配置
```

安装更短的 `/omc` 命令别名（安装一次即可）：

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/install-alias.mjs"
```

在真实终端打开全屏键盘配置菜单（`↑↓` 移动，`空格`/`回车` 切换，`p` 预览，`e` 排序，`s` 保存，`q` 退出）：

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/config.mjs"
```

配置保存在 `~/.claude/plugins/oh-my-claude/config.json`（支持 `$CLAUDE_CONFIG_DIR`）。

| 选项 | 作用 |
| --- | --- |
| `lineLayout` | `expanded`（多行）或 `compact`（单行） |
| `elementOrder` | 自定义显示块与排列顺序 |
| `display.showPhase` | 在上下文行显示 `◕‿◕ THINKING 583ch → ANSWER` |
| `display.todoTree` | OMP 风格 `TODO` 树（`☑`/`⏺`/`☐`） |
| `display.showCacheMiss` | 显示 `Miss 2/18` 及最近未命中原因 |
| `display.usageEta` | 按窗口平均速率预测 `ETA ~1h20m` |
| `display.showGitSha` / `showGitRemote` | 显示 `@5da0b4e`、`origin owner/repo` |
| `display.flexSpacer` | 将首行最后一段推至右边缘 |
| `display.prefixes` | 自定义字段前缀，如 `{"context":"CTX","cost":"花费"}` |
| `colors.*` | 逐字段颜色覆盖（`#rrggbb`、颜色名或 0–255） |
| `display.separatorStyle` | `dot`、`bar` 或 `powerline` |
| `display.minimalist` | 隐藏标签，只留数值 |
| `gitStatus.showFileStats` | `+2 ~1 !0 ?3`（已暂存、未暂存、冲突、未跟踪） |

## 架构与隐私

- **核心 HUD**：运行在受限的 Node 权限模型与导入白名单中，禁止启动外部进程、访问网络模块或写入自身数据目录之外的位置；采集器仅运行固定的 `git`、`jj` 与内存探测。`--extra-cmd` 默认关闭，除非显式设置 `CLAUDE_HUD_ALLOW_EXTRA_CMD=1`。
- **对话流 Mod（`dividers`、`ui-themes`）**：通过 Claude Code 的 `mod` 接口在本地渲染卡片、分隔线与主题。详见 [ARCHITECTURE.md](ARCHITECTURE.md)。

## 环境要求与开发

- **环境要求**：Claude Code `v2.1.260+`（`dividers` 需 `v2.1.287+`），Node.js `22.18+`（可用 Bun 启动，渲染运行在 Node 上）。

```bash
git clone https://github.com/wahaha1024/oh-my-claude
cd oh-my-claude
npm ci
npm test
npm run typecheck
```

状态栏基于零运行时依赖的 TypeScript 子集编写，由 Node 直接运行。详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 致谢

本项目最初基于 [claude-hud](https://github.com/jarrodwatts/claude-hud)（MIT）演进而来，并大幅扩展为完整的 OMP 风格 HUD、工具卡片与统一 UI 主题套件。青瓷（`claude-qingci`）配色取自 [墨观 Inkstone](https://github.com/wahaha1024/inkstone)。

## 许可

MIT，见 [LICENSE](LICENSE)。
