# Oh My Claude

An OMP-style status line for Claude Code: a multi-line HUD with Nerd Font icons, per-field colors, context and usage bars, tool and agent activity, todo progress, prompt-cache state, and a full-screen Chinese configuration menu.

![Oh My Claude status line](preview-5-2.png)

English | [中文](README.zh.md)

## Why

Claude Code's default status line shows one compact row. Oh My Claude turns it into a readable dashboard: what the model is doing, how full the context is, which tools and subagents are running, how much the session has cost, and whether the prompt cache is warm — without leaving the terminal.

It is a **status-line plugin**, not a chat renderer. It cannot collapse tool output or expand thinking blocks; Claude Code draws those itself. See [Scope](#scope) for the exact boundary.

## Install

Inside Claude Code:

```
/plugin marketplace add wahaha1024/oh-my-claude
/plugin install oh-my-claude@oh-my-claude
/reload-plugins
/hud
```

`/hud` inspects your setup and points `statusLine` at the plugin after asking you. It needs Node.js 22.18 or later (Claude Code v2.1.260 or later).

From a terminal instead:

```bash
claude plugin marketplace add wahaha1024/oh-my-claude
claude plugin install oh-my-claude@oh-my-claude
```

Then run `/reload-plugins` and `/hud` in a session.

## Default mods (recommended)

`dividers` (thinking box, FINAL ANSWER divider, per-turn stats) and `ui-themes` (padded prompt/reply boxes, themed markdown, and `/ui-theme` which also recolours the status line) are the recommended default mods.

Install the main plugin and both mods in one step:

```bash
node scripts/setup-defaults.mjs
```

The installer also sets `viewMode: "verbose"`, `showThinkingSummaries: true`, `theme: "light"` and `env.CLAUDE_CODE_ENABLE_TODO_TOOLS: "true"` when they are unset — thinking shown expanded, the ui-themes light (`claude-qingci`) palette selected, and Claude Code's todo/task tools (TaskCreate/TaskUpdate) enabled so the HUD TODO tree has data (Claude Code keeps them off by default). `hud install` writes `statusLine.padding: 0` when unset (only when the user has not chosen a padding). A plugin installed straight from the marketplace never runs the installer, so the bundled `hooks/defaults.mjs` fills the same style keys on the first session that loads the plugin — again only where a value is unset, backing `settings.json` up once as `settings.json.bak-omc-defaults`.

### Terminal font

`setup-defaults.mjs` also runs `scripts/setup-font.mjs`, which installs [Maple Mono NF CN](https://github.com/subframe7536/maple-font) (user scope, ~160 MB download on first run) and points local terminals at it:

- Windows: registers the core TTFs under `%LOCALAPPDATA%\Microsoft\Windows\Fonts`, sets the Windows Terminal default `profiles.defaults.font.face`, and writes `terminalFontFamily` into every Orca `profile-state.db` (restart Orca to apply).
- Linux/macOS: copies the TTFs into `~/.local/share/fonts/maple-nf-cn/` (or `~/Library/Fonts`) and runs `fc-cache`.

Opt out with `OMC_SKIP_FONT=1`; override the family with `OMC_FONT_FAMILY`, keep every weight (default installs only Regular/Bold/Italic/BoldItalic — Windows GDI splits the rest into separate families that clutter the font picker) with `OMC_FONT_WEIGHTS=all`, the archive with `MAPLE_FONT_URL`, or run `node scripts/setup-font.mjs --check` / `--zip <path>` standalone.

Or inside Claude Code:

```
/plugin install dividers@oh-my-claude
/plugin install ui-themes@oh-my-claude
```

## What you see

Expanded layout (default): one row per group.

```
󰵗 [Opus 5.5 󰪣 high] · 󰁑 auth-fix · 󰔚 12m
 Context █████░░░░░ 45% (90k/200k) · ◕‿◕ THINKING 583ch → ANSWER
 Cache hit 91.0% Miss 2/18 · Tokens 262k (in: 6k, out: 2k, cache: 254k) · Cost $1.23 | $0.56/hr
 ✓ Bash ×4 | ✓ Edit ×2 | ✓ Read ×1
 ◐ explore [haiku]: Finding the auth path (2m 15s)
 ▸ Fix authentication bug (2/5)
```

Compact layout: a single line.

```
󰗚 [Opus 5.5] █████░░░░░ 45% | 󰁑 auth-fix | 󰔚 12m |  Cache hit 91.0% | Cost $1.23
```

Fields can be reordered, hidden, recolored, and relabeled from the config menu.

## Configure

```text
/oh-my-claude:OMC                    # guided menu: display / layout / colors / preview / import / export
/oh-my-claude:OMC 极简                 # one-step setting
/oh-my-claude:OMC 模型颜色 #ff0000     # color override
/oh-my-claude:OMC 预览                 # render the current config with a sample payload
```

The shorter `/omc` is available after installing the alias (below).

For a full-screen keyboard menu, run the configuration script in a real terminal:

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/config.mjs"
```

Keys: `↑↓` move, `Space`/`Enter` toggle, `p` preview, `e` reorder components, `s` save, `q` quit.

Settings live in `~/.claude/plugins/oh-my-claude/config.json` (under `$CLAUDE_CONFIG_DIR` when set). The menu can also set the status-line refresh interval in `settings.json`.

### Useful options

| Option | Effect |
|---|---|
| `lineLayout` | `expanded` (multi-line) or `compact` (single line) |
| `elementOrder` | Which blocks appear, and in what order |
| `display.showPhase` | `◕‿◕ THINKING 583ch → ANSWER` on the context row |
| `display.todoTree` | Draw the OMP-style `TODO` tree (group line + one `☑`/`⏺`/`☐` row per task) instead of the single `▸ … (n/m)` progress line |
| `display.showCacheMiss` | `Miss 2/18` and the last miss cause |
| `display.usageEta` | `ETA ~1h20m` projected from the window's average rate |
| `display.showGitSha` / `showGitRemote` | `@5da0b4e`, `origin owner/repo` |
| `display.flexSpacer` | Push the last first-line segment to the right edge |
| `display.prefixes` | Rename labels, e.g. `{"context":"CTX","cost":"花费"}` |
| `colors.*` | Per-field color overrides (`#rrggbb`, a color name, or 0–255) |
| `display.separatorStyle` | `dot`, `bar`, or `powerline` |
| `display.minimalist` | Drop labels, keep values |
| `gitStatus.showFileStats` | `+2 ~1 !0 ?3`: staged, unstaged, conflicts, untracked |

Run the same script with `--list` for every key and its current value, or `--export <path>` / `--import <path>` to back up and restore a configuration.

### Theme

The plugin ships `oh-my-claude-light` (`themes/oh-my-claude-light.json`). Pick it in `/theme`; it keeps Claude Code's light preset and recolors the accent tokens to the OMP purple.

### Enable the `/omc` shorthand

The plugin command is `/oh-my-claude:OMC`. The shorter `/omc` is a user command; install it once:

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/install-alias.mjs"
```

This writes `~/.claude/scripts/omc.mjs` and `~/.claude/commands/omc.md`, and takes effect in the next session.

### Optional transcript mod

`omp-dividers` (in `mods/omp-dividers/`) draws the thinking box, the FINAL ANSWER divider and a per-turn stats footer in the transcript. It needs Claude Code 2.1.287+ and installs from the same marketplace:

```
/plugin install omp-dividers@oh-my-claude
```

### Optional message-box themes

`ui-themes` (in `mods/ui-themes/`) pads the prompt and reply boxes and recolours reply markdown. It follows Claude Code's light/dark setting on session start: dark gets `claude-warm` (terracotta on charcoal), light gets `claude-qingci` (Qingci celadon, colours from [inkstone](https://github.com/Konata9/inkstone)). `claude-warm-light` (warm paper) stays installed and selectable. `/ui-theme <name>` switches themes, `/ui-theme list` lists them, and any hand-picked name is left alone by the automatic switch. With `theme: auto` Claude Code resolves light/dark at runtime and never writes it where the plugin can read it, so the switch asks Orca instead (the `theme` in its `profile-state.db`); a `/theme` or `/config` change re-applies the palette immediately.

```
/plugin install ui-themes@oh-my-claude
```

Theme files live in `~/.claude/ui-themes/` and the active name in `~/.claude/ui-themes/active`; the status line reads the same files, so one switch recolours the boxes, the markdown and the HUD together.

### Tool call cards

The same mod draws every tool call the OMP way: a rounded card that wraps the whole call. The head line carries a status glyph (`✓` done, `▶` running, `✗` failed, `⊘` interrupted) and the command, syntax-coloured with the theme palette (keywords, strings, variables, comments), with right-aligned error tags (`+err`, `exit N`). While a call runs, the footer refreshes as `elapsed X`; after completion it shows the measured `Wall: X` duration, without duplicating Claude Code's turn timing. Output sits under a `├─ Output ─┤` divider, tinted dim, with `stderr` in red; a long body collapses to a `│ ⇣ N more · showing X of Y (Ctrl+O: Expand)` hint. The card closes with a `╰─ Wall: X · Timeout: Y ─╯` footer. `Write` shows its content as a green `ADDITION` block; `Edit`/`MultiEdit` show red `DELETION` and green `ADDITION` blocks of `-`/`+` lines; `TodoWrite` shows a checklist of `☐` pending, `⏺` in-progress and `✔` done. An inline `node -e` / `python -c` script is tinted as code. Colours come from the active theme, so the cards use the same palette as the boxes. The card spans the terminal width like OMP (recomputed from the viewport on every render) and long commands and expanded output wrap to that width; narrow terminals and result shapes the card does not model fall back to Claude Code's native renderer. The card paints a dedicated low-saturation background (`#d8e1e8`, light blue, on `claude-qingci`) so it stands off the page.

The card is a single Text tree with box-drawing characters for the frame. A bare `ToolUse` renders in an inline context where `Box` and `engine` nodes are refused ("Box inside an inline element"), so the one renderer serves both `ToolUse` and the block-level `ToolGroup` without a Box. `ctrl+o` shows the whole output either way.

Tool cards fold the same way in every view. In the default view `isExpanded` follows `ctrl+o`, so `ctrl+o` expands the card. In the verbose view (`viewMode: "verbose"`, which keeps thinking expanded) Claude Code reports `isExpanded: true` for every tool row, so the mod folds cards by default there too and shows the same `⇣ N more · showing X of Y (Ctrl+O: Expand)` hint; other text results the card does not model (MCP tools, searches) get a `… +N lines (ctrl+o to expand)` fallback, and `Read` text results are drawn by the card with right-aligned line numbers. Every fold is overridable per theme with a `fold` object in the active `~/.claude/ui-themes/<name>.json`:

```json
{
  "fold": { "cards": 10, "code": 12, "verbose": true }
}
```

`cards` is the card body row limit (0 disables the card fold), `code` the reply fenced-code line limit (0 shows every line), and `verbose: false` makes verbose view honour `isExpanded` (which the engine keeps `true` there) instead of folding by default.

### Reply code blocks

Fenced code in a reply is drawn the OMP way: indented two spaces, syntax-coloured, and with **no background of its own** — only the tool cards and the reply box carry a background. A block longer than 12 lines shows its first 12 and a `… +N lines (/copy for the full code)` line, so one long answer no longer pushes the conversation out of reach. `/copy` still holds the whole block and the stored transcript keeps the source; there is no in-session expand (the render hook is not told when `ctrl+o` switches views).

## Scope

What the plugin controls:

- the status line under the prompt, refreshed by Claude Code;
- the `/OMC` command and the configuration menu;
- installed files and settings written by `hud install`.

What it does not control:

- assistant output, tool rendering, and thinking blocks in the transcript;
- collapsing or expanding Bash output (`Ctrl+O` and `verbose` are Claude Code's own);
- keyboard shortcuts.

Claude Code's `mod` API can redraw transcript components, but it is a separate mechanism; this plugin ships a status line only.

## Privacy

The rendering logic runs in a locked-down Node process. Node's permission model blocks it from starting programs, reading credentials, and writing outside its own data folder; an import fence keeps network modules and globals out of reach. A small separate collector runs only the fixed `git`, `jj`, and memory probes it needs. The HUD reads Claude Code's stdin, the session transcript, Claude config files, and git or jj metadata for the current directory, and calls no undocumented APIs.

`--extra-cmd` runs a shell command on every refresh. It stays disabled unless `CLAUDE_HUD_ALLOW_EXTRA_CMD=1` is set; treat it as arbitrary code execution.

## Requirements

- Claude Code v2.1.260 or later
- Node.js 22.18 or later (Bun can launch the HUD; rendering then runs on Node)

## Development

```bash
git clone https://github.com/wahaha1024/oh-my-claude
cd oh-my-claude
npm ci
npm test
npm run typecheck
```

The status line is written in a small, dependency-free TypeScript subset that Node runs directly; there is no build step. See [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

## License

MIT. See [LICENSE](LICENSE).
