# ui-themes (mod)

Optional mod for oh-my-claude: padded prompt/reply boxes, reply markdown in theme colours, and a
`/ui-theme` command to switch. The HUD status line reads the same `~/.claude/ui-themes` files, so a
theme switch recolours the boxes, the markdown and the status line together.

## Themes

Ships with `claude-warm` (terracotta/charcoal, default) and `night-blue` (Tokyo Night). Add your own
by dropping a `<name>.json` in `~/.claude/ui-themes/`.

## Commands

- `/ui-theme` — pick a theme from a list (↑/↓, Enter, Esc)
- `/ui-theme <name>` — switch directly
- `/ui-theme next` — cycle to the next theme
- `/ui-theme list` — show the current theme and the available ones

## Status line

The HUD (`oh-my-claude`) reads `~/.claude/ui-themes/active` and maps each theme's `statusline`
colours onto its tokens. Dark (the default when no light theme is chosen) uses `claude-warm`;
`OH_MY_CLAUDE_THEME=obsidian` forces the OMP obsidian palette, `OH_MY_CLAUDE_THEME=light` forces the
light macaron status line.

Credits: theme format and the prompt/reply/markdown hooks derive from
[yugal1107/ui-themes](https://github.com/yugal1107/ui-themes) (MIT).
