# Oh My Claude

OMP 风格的 Claude Code 状态栏：多行 HUD、Nerd Font 图标、逐字段配色、上下文与用量进度条、工具与子代理活动、待办进度、提示缓存状态，以及全屏中文配置菜单。

![Oh My Claude 状态栏](preview-5-2.png)

[English](README.md) | 中文

## 为什么

Claude Code 自带的状态栏只有一行。Oh My Claude 把它变成一块可读的仪表盘：模型在做什么、上下文用了多少、有哪些工具和子代理在跑、这次会话花了多少钱、提示缓存是否命中——都不用离开终端。

它是**状态栏插件**，不是对话渲染器。它不能折叠工具输出，也不能展开 thinking 正文；那些由 Claude Code 自己绘制。边界见[范围](#范围)。

## 安装

在 Claude Code 内执行：

```
/plugin marketplace add wahaha1024/oh-my-claude
/plugin install oh-my-claude@oh-my-claude
/reload-plugins
/hud
```

`/hud` 会检查环境，征得同意后把 `statusLine` 指向插件。需要 Node.js 22.18 或更高版本（Claude Code v2.1.260+）。

也可以从终端安装：

```bash
claude plugin marketplace add wahaha1024/oh-my-claude
claude plugin install oh-my-claude@oh-my-claude
```

然后在会话里执行 `/reload-plugins` 和 `/hud`。

## 显示效果

扩展布局（默认）：一行一组。

```
󰵗 [Opus 5.5 󰪣 high] · 󰁑 auth-fix · 󰔚 12m
 Context █████░░░░░ 45% (90k/200k) · ◕‿◕ THINKING 583ch → ANSWER
 Cache hit 91.0% Miss 2/18 · Tokens 262k (in: 6k, out: 2k, cache: 254k) · Cost $1.23 | $0.56/hr
 ✓ Bash ×4 | ✓ Edit ×2 | ✓ Read ×1
 ◐ explore [haiku]: Finding the auth path (2m 15s)
 ▸ Fix authentication bug (2/5)
```

紧凑布局：单行。

```
󰗚 [Opus 5.5] █████░░░░░ 45% | 󰁑 auth-fix | 󰔚 12m |  Cache hit 91.0% | Cost $1.23
```

字段可以重排、隐藏、改色、改标签。

## 配置

```text
/oh-my-claude:OMC                    # 分组菜单：显示 / 布局 / 颜色 / 预览 / 导入导出
/oh-my-claude:OMC 极简                 # 单步设置
/oh-my-claude:OMC 模型颜色 #ff0000     # 颜色覆盖
/oh-my-claude:OMC 预览                 # 用样例数据渲染当前配置
```

更短的 `/omc` 在安装别名后可用（见下文）。

需要全屏键盘菜单时，在真实终端运行：

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/config.mjs"
```

按键：`↑↓` 移动，`空格`/`回车` 切换，`p` 预览，`e` 组件排序，`s` 保存，`q` 退出。

配置保存在 `~/.claude/plugins/oh-my-claude/config.json`（设置了 `$CLAUDE_CONFIG_DIR` 时在其下）。菜单也可以把状态栏刷新间隔写进 `settings.json`。

### 常用选项

| 选项 | 作用 |
|---|---|
| `lineLayout` | `expanded`（多行）或 `compact`（单行） |
| `elementOrder` | 显示哪些块、按什么顺序 |
| `display.showPhase` | 在上下文行显示 `◕‿◕ THINKING 583ch → ANSWER` |
| `display.showCacheMiss` | `Miss 2/18` 及最近未命中原因 |
| `display.usageEta` | 按窗口平均速率预测 `ETA ~1h20m` |
| `display.showGitSha` / `showGitRemote` | `@5da0b4e`、`origin owner/repo` |
| `display.flexSpacer` | 把首行最后一段推到右边缘 |
| `display.prefixes` | 改标签文字，例如 `{"context":"CTX","cost":"花费"}` |
| `colors.*` | 逐字段颜色覆盖（`#rrggbb`、颜色名或 0–255） |
| `display.separatorStyle` | `dot`、`bar` 或 `powerline` |
| `display.minimalist` | 去掉标签，只留数值 |
| `gitStatus.showFileStats` | `+2 ~1 !0 ?3`：已暂存、未暂存、冲突、未跟踪 |

查看全部键与当前值：同一脚本加 `--list`；备份与恢复：`--export <path>` / `--import <path>`。

### 主题

插件自带 `oh-my-claude-light`（`themes/oh-my-claude-light.json`）。在 `/theme` 中选择即可；它保留 Claude Code 亮色预设，把强调色换成 OMP 紫。

### 启用 `/omc` 简写

插件命令的完整写法是 `/oh-my-claude:OMC`。更短的 `/omc` 是用户级命令，安装一次即可：

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/install-alias.mjs"
```

它会写入 `~/.claude/scripts/omc.mjs` 与 `~/.claude/commands/omc.md`，下次会话生效。

### 可选的对话流 mod

`dividers`（`mods/dividers/`）会在对话流里绘制思考框、FINAL ANSWER 分隔和每轮统计行，需要 Claude Code 2.1.287+，从同一市场安装：

```
/plugin install dividers@oh-my-claude
```

`ui-themes`（`mods/ui-themes/`）负责提示/回复气泡、主题配色和工具卡片；主题文件在 `~/.claude/ui-themes/`，用 `/ui-theme` 切换。`scripts/setup-defaults.mjs` 会一次装好主插件、`dividers` 和 `ui-themes`，并写入样式默认值（仅补未设置项）：`viewMode: "verbose"`、`showThinkingSummaries: true`、`theme: "light"`、`env.CLAUDE_CODE_ENABLE_TODO_TOOLS: "true"`；`hud install` 另写 `statusLine.padding: 0`。只从市场安装插件时，`hooks/defaults.mjs` 会在首次会话补齐同样的样式键，并备份 `settings.json` 为 `settings.json.bak-omc-defaults`。

verbose 视图下 `isExpanded` 恒为 `true`，`ui-themes` 仍默认折叠工具卡片与结果：前 10 行加 `⇣ N more · showing X of Y (Ctrl+O: Expand)`；`Read` 文本结果也由卡片接管并带行号折叠，其他文本结果用 `… +N lines (ctrl+o to expand)` 兜底。折叠行为可在主题 JSON 里用 `fold` 覆盖：`{ "cards": 10, "code": 12, "verbose": true }`（`0` 关闭对应折叠，`verbose: false` 让 verbose 视图按 `isExpanded` 全部展开）。

## 范围

插件控制的部分：

- 输入框下方的状态栏，由 Claude Code 触发刷新；
- `/OMC` 命令与配置菜单；
- `hud install` 写入的启动脚本与设置。

插件不控制的部分：

- 对话正文、工具输出、thinking 块的渲染；
- 折叠或展开 Bash 输出（`Ctrl+O` 和 `verbose` 属于 Claude Code）；
- 键盘快捷键。

Claude Code 的 `mod` 接口可以重绘对话流组件，但那是另一套机制；本插件只提供状态栏。

## 隐私

渲染逻辑运行在受限的 Node 进程中。Node 权限模型禁止它启动程序、读取凭据、写入自身数据目录之外的位置；导入白名单把网络模块和全局对象挡在外面。单独的采集器只运行固定的 `git`、`jj` 和内存探测。HUD 读取 Claude Code 的 stdin、会话 transcript、Claude 配置文件，以及当前目录的 git/jj 元数据，不调用未公开 API。

`--extra-cmd` 会在每次刷新时执行 shell 命令。除非设置 `CLAUDE_HUD_ALLOW_EXTRA_CMD=1`，否则它不生效；请把它当作任意代码执行。

## 环境要求

- Claude Code v2.1.260 或更高
- Node.js 22.18 或更高（Bun 可以启动 HUD，渲染仍走 Node）

## 开发

```bash
git clone https://github.com/wahaha1024/oh-my-claude
cd oh-my-claude
npm ci
npm test
npm run typecheck
```

状态栏用一小份无依赖的 TypeScript 子集写成，由 Node 直接运行，没有构建步骤。详见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [ARCHITECTURE.md](ARCHITECTURE.md)。

## 许可

MIT，见 [LICENSE](LICENSE)。
