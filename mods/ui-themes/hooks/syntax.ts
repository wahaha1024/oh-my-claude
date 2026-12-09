export type Tok = { t: string; c?: string }

/** Colours a line is allowed to use; the theme's markdown palette. */
export type Pal = { heading: string; code: string; link: string; quote: string }

const KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac',
  'function', 'return', 'export', 'local', 'in', 'select', 'time', 'echo', 'printf', 'print',
  'cd', 'ls', 'mkdir', 'rm', 'rmdir', 'cp', 'mv', 'cat', 'grep', 'sed', 'awk', 'sleep', 'node',
  'python', 'python3', 'py', 'npm', 'npx', 'pnpm', 'yarn', 'git', 'curl', 'wget', 'orca', 'bash',
  'sh', 'source', 'set', 'unset', 'test', 'true', 'false', 'import', 'from', 'def', 'class',
  'const', 'let', 'var', 'await', 'async', 'new', 'this', 'try', 'catch', 'finally',
])

/**
 * A tiny syntax highlighter: strings, variables, comments, keywords.
 * Good enough to colour a command or a code block the way OMP does,
 * without a real lexer. Never sets a background.
 */
export function highlight(line: string, pal: Pal): Tok[] {
  const toks: Tok[] = []
  const re = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|#[^\n]*|[A-Za-z_][A-Za-z0-9_.-]*|\d+(?:\.\d+)?|\s+|[^A-Za-z0-9_\s])/g
  for (const m of line.matchAll(re)) {
    const s = m[0]
    let c: string | undefined
    if (s.startsWith('#') && s.length > 1) c = pal.quote
    else if (s[0] === "'" || s[0] === '"' || s[0] === '`') c = pal.code
    else if (s[0] === '$') c = pal.link
    else if (KEYWORDS.has(s)) c = pal.heading
    else if (/^\d/.test(s)) c = pal.link
    toks.push(c ? { t: s, c } : { t: s })
  }
  return toks.length ? toks : [{ t: line }]
}
