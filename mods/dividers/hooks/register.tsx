import type { Register } from 'claude-code'

// Live state for the turn being drawn. A reload resets it; the next turn refills it.
let inTurn = false
let thinkingChars = 0
let steps = 0

// Macaron, low-saturation accents: lavender for thinking, soft orange for the final answer.
const THINK_ACCENT = '#b9a6dc'
const FINAL_ACCENT = '#e8bb7e'
const RULE = '─'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function formatClock(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}m${s}s` : `${s}s`
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export const register: Register = on => {
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      inTurn = true
      thinkingChars = 0
      steps = 0
    }
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) steps += 1
    for await (const chunk of next(e)) {
      if (chunk.kind === 'thinking' && e.agentId === undefined) thinkingChars += chunk.text.length
      yield chunk
    }
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) return result
    inTurn = false
    if (e.reason !== 'answer' || !e.usage) return result

    const usage = e.usage
    const cache = usage.cache_read_input_tokens + usage.cache_creation_input_tokens
    const seconds = Math.max(0.001, e.durationMs / 1000)
    const rate = usage.output_tokens / seconds
    const stepMs = steps > 0 ? e.durationMs / steps : e.durationMs
    const line = [
      '◕‿◕',
      formatClock(await $.clock.now()),
      `Δ ${formatDuration(e.durationMs)}`,
      `↑${formatTokens(usage.input_tokens)}`,
      `↓${formatTokens(usage.output_tokens)}`,
      `⛁${formatTokens(cache)}`,
      `◷ ${formatDuration(stepMs)}`,
      `⚡${rate.toFixed(1)}/s`,
    ].join(' · ')

    return { ...result, text: line }
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const node = await next(e)
    if (!e.props.isFirstOfReply) return node
    const showThinking = inTurn && thinkingChars > 0

    const { Box, Text } = $.ui.resolve(e)
    const columns = e.viewport?.columns ?? 80
    // OMP-style compact divider: cap the box/rule width instead of spanning the whole terminal.
    const width = Math.max(20, Math.min(columns - 4, 78))
    const rule = RULE.repeat(width)

    return (
      <Box flexDirection="column">
        {showThinking ? (
          <Box borderStyle="round" borderColor={THINK_ACCENT} width={width} justifyContent="center">
            <Text color={THINK_ACCENT} bold>{`◕‿◕ THINKING DONE · ${thinkingChars} chars ◕‿◕`}</Text>
          </Box>
        ) : null}
        <Text dimColor>{rule}</Text>
        <Box width={width} justifyContent="center">
          <Text color={FINAL_ACCENT} bold>{'◕‿◕ FINAL ANSWER ◕‿◕'}</Text>
        </Box>
        <Text dimColor>{rule}</Text>
        {node}
      </Box>
    )
  })
}