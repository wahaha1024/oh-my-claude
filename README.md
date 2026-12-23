English | [中文](README.zh.md)

# Oh My Claude

**An OMP-style HUD, collapsible tool call cards, transcript dividers, and unified UI themes for Claude Code.**

[![Version](https://img.shields.io/badge/version-0.22.35-7c6af6?style=flat-square)](https://github.com/wahaha1024/oh-my-claude/releases)
[![GitHub Stars](https://img.shields.io/github/stars/wahaha1024/oh-my-claude?style=flat-square&color=7c6af6)](https://github.com/wahaha1024/oh-my-claude/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-7c6af6?style=flat-square)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude_Code-v2.1.260%2B-7c6af6?style=flat-square)](https://docs.anthropic.com/en/docs/claude-code)

![Oh My Claude status line](preview-5-2.png)

## Why Oh My Claude

Claude Code's default terminal UI compresses status into a single line and prints raw, sprawling tool output. **Oh My Claude** turns it into a clean, readable OMP-style workspace:

- **Multi-line / Compact HUD (`oh-my-claude`)**: Nerd Font icons, context & rate-limit bars, prompt-cache hit/miss diagnostics, active tools, subagents, TODO tree, git/jj status, session cost, and an interactive full-screen configuration menu.
- **Collapsible Tool Call Cards & Unified Themes (`ui-themes`)**: Rounded full-width tool cards with syntax highlighting, live elapsed/wall timers, diff blocks, automatic folding for long output and reply code blocks (>12 lines), plus synchronized light/dark palettes (`claude-qingci`, `claude-warm`, `claude-warm-light`) across message boxes, markdown, and the HUD.
- **Transcript Dividers (`dividers`)**: Framed thinking blocks, `FINAL ANSWER` dividers, and per-turn stats footers.
- **One-Step Font Setup**: Optional automated installer for [Maple Mono NF CN](https://github.com/subframe7536/maple-font) across Windows Terminal, Orca, Linux, and macOS.

![Oh My Claude full workspace preview](preview-16-9.png)

## Quick Install

### Inside Claude Code

```text
/plugin marketplace add wahaha1024/oh-my-claude
/plugin install oh-my-claude@oh-my-claude
/plugin install dividers@oh-my-claude
/plugin install ui-themes@oh-my-claude
/reload-plugins
/hud
```

`/hud` inspects your environment and points `statusLine` at the plugin after confirmation.

### One-Step Setup (Plugin + Default Mods + Recommended Defaults)

From a cloned repo:

```bash
node scripts/setup-defaults.mjs
```

This installs the core HUD plus `dividers` and `ui-themes`, and sets unset defaults (`viewMode: "verbose"`, `showThinkingSummaries: true`, `theme: "light"` with `claude-qingci`, `env.CLAUDE_CODE_ENABLE_TODO_TOOLS: "true"`, and `statusLine.padding: 0`). When installing directly from the marketplace, the bundled `hooks/defaults.mjs` applies the same unset keys on first session start after backing up `settings.json` once to `settings.json.bak-omc-defaults`.

### Terminal Font (Optional)

`setup-defaults.mjs` also runs `scripts/setup-font.mjs` to install [Maple Mono NF CN](https://github.com/subframe7536/maple-font) (~160 MB on first run) and configure local terminals:

- **Windows**: Registers core TTFs under `%LOCALAPPDATA%\Microsoft\Windows\Fonts`, sets Windows Terminal `profiles.defaults.font.face`, and writes `terminalFontFamily` into Orca `profile-state.db` (restart Orca to apply).
- **Linux / macOS**: Installs TTFs to `~/.local/share/fonts/maple-nf-cn/` (or `~/Library/Fonts`) and refreshes font cache.

Opt out with `OMC_SKIP_FONT=1`, override the family with `OMC_FONT_FAMILY`, install all weights with `OMC_FONT_WEIGHTS=all`, or run `node scripts/setup-font.mjs --check` / `--zip <path>` standalone.

## HUD Layouts

**Expanded layout (default)**:

```text
󰵗 [Opus 5.5 󰪣 high] · 󰁑 auth-fix · 󰔚 12m
 Context █████░░░░░ 45% (90k/200k) · ◕‿◕ THINKING 583ch → ANSWER
 Cache hit 91.0% Miss 2/18 · Tokens 262k (in: 6k, out: 2k, cache: 254k) · Cost $1.23 | $0.56/hr
 ✓ Bash ×4 | ✓ Edit ×2 | ✓ Read ×1
 ◐ explore [haiku]: Finding the auth path (2m 15s)
 ▸ Fix authentication bug (2/5)
```

**Compact layout (single line)**:

```text
󰗚 [Opus 5.5] █████░░░░░ 45% | 󰁑 auth-fix | 󰔚 12m |  Cache hit 91.0% | Cost $1.23
```

## Bundled Mods

### `ui-themes` — Unified Themes, Tool Call Cards & Code Folding

- **Synchronized Themes**: Automatically follows Claude Code's light/dark mode (`claude-qingci` celadon for light, `claude-warm` terracotta on charcoal for dark, plus `claude-warm-light` warm paper). Switch anytime with `/ui-theme <name>` or list with `/ui-theme list`. Switching recolors message boxes, markdown, tool cards, and the HUD together.
- **OMP-Style Tool Call Cards**: Full-width rounded cards with status glyphs (`✓`, `▶`, `✗`, `⊘`), syntax-colored commands, right-aligned error tags (`+err`, `exit N`), live `elapsed` / `Wall` durations, `ADDITION` / `DELETION` blocks for `Write` / `Edit`, checklists for `TodoWrite`, and line-numbered `Read` views.
- **Smart Folding**: Long tool outputs fold in both default and verbose views (`Ctrl+O` to expand). Reply fenced code blocks indent cleanly with no background box and fold after 12 lines (`… +N lines (/copy for the full code)`). Override fold limits per theme in `~/.claude/ui-themes/<name>.json`:

```json
{
  "fold": { "cards": 10, "code": 12, "verbose": true }
}
```

### `dividers` — Thinking Box & Turn Stats

Draws framed thinking blocks, a `FINAL ANSWER` divider, and a per-turn stats footer in the transcript (requires Claude Code `2.1.287+`).

### Built-in Claude Code Themes

The core plugin also ships three Claude Code accent themes (`oh-my-claude-light`, `oh-my-claude-dark`, `oh-my-claude-warm`), selectable via `/theme`.

## Configuration

```text
/oh-my-claude:OMC                    # guided menu: display / layout / colors / preview / import / export
/oh-my-claude:OMC 极简                 # one-step minimalist preset
/oh-my-claude:OMC 模型颜色 #ff0000     # per-field color override
/oh-my-claude:OMC 预览                 # render current config with a sample payload
```

Install the shorter `/omc` command alias once:

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/install-alias.mjs"
```

Launch the interactive full-screen keyboard menu in a terminal (`↑↓` move, `Space`/`Enter` toggle, `p` preview, `e` reorder, `s` save, `q` quit):

```bash
node "$(ls -d ~/.claude/plugins/cache/oh-my-claude/oh-my-claude/*/ | sort -V | tail -1)scripts/config.mjs"
```

Settings are stored in `~/.claude/plugins/oh-my-claude/config.json` (respecting `$CLAUDE_CONFIG_DIR`).

| Option | Effect |
| --- | --- |
| `lineLayout` | `expanded` (multi-line) or `compact` (single line) |
| `elementOrder` | Choose which HUD blocks appear and in what order |
| `display.showPhase` | `◕‿◕ THINKING 583ch → ANSWER` on the context row |
| `display.todoTree` | OMP-style `TODO` tree (`☑`/`⏺`/`☐`) instead of single-line progress |
| `display.showCacheMiss` | Show `Miss 2/18` and last cache-miss cause |
| `display.usageEta` | Show `ETA ~1h20m` projected from window average rate |
| `display.showGitSha` / `showGitRemote` | Show `@5da0b4e`, `origin owner/repo` |
| `display.flexSpacer` | Right-align the last segment on the first row |
| `display.prefixes` | Customize field labels, e.g. `{"context":"CTX","cost":"Cost"}` |
| `colors.*` | Per-field colors (`#rrggbb`, color name, or 0–255) |
| `display.separatorStyle` | `dot`, `bar`, or `powerline` |
| `display.minimalist` | Hide labels, keep values |
| `gitStatus.showFileStats` | `+2 ~1 !0 ?3` (staged, unstaged, conflicts, untracked) |

## Architecture & Privacy

- **Core HUD**: Runs inside Node's permission model with an import fence that blocks spawning subprocesses, network modules, and writes outside its own data directory. A small separate collector runs only fixed `git`, `jj`, and memory probes. `--extra-cmd` stays disabled unless `CLAUDE_HUD_ALLOW_EXTRA_CMD=1` is explicitly set.
- **Mods (`dividers`, `ui-themes`)**: Use Claude Code's `mod` API to render transcript cards, dividers, and themes locally. See [ARCHITECTURE.md](ARCHITECTURE.md) for rendering internals.

## Requirements & Development

- **Requirements**: Claude Code `v2.1.260+` (`v2.1.287+` for `dividers`), Node.js `22.18+` (Bun can launch the HUD; rendering runs on Node).

```bash
git clone https://github.com/wahaha1024/oh-my-claude
cd oh-my-claude
npm ci
npm test
npm run typecheck
```

The status line runs directly on Node's native TypeScript support with zero runtime dependencies. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgments

Originally derived from [claude-hud](https://github.com/jarrodwatts/claude-hud) (MIT) and expanded into a full OMP-style HUD, tool-card, and UI theme suite. Celadon (`claude-qingci`) palette colors are drawn from [Inkstone](https://github.com/wahaha1024/inkstone).

## License

MIT. See [LICENSE](LICENSE).
