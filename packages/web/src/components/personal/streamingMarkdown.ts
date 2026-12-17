const blankLine = /(?<=\n)[ \t]*\r?\n(?:[ \t]*\r?\n)*/u

export type StreamingMarkdownState = {
  blocks: string[]
  pending: string
}

export function appendStreamingMarkdown(
  state: StreamingMarkdownState,
  text: string,
): StreamingMarkdownState {
  if (!text) return state

  const combined = state.pending + text
  const parts = combined.split(blankLine)
  if (parts.length === 1) {
    return { blocks: state.blocks, pending: combined }
  }

  const completed = parts.slice(0, -1).filter(part => part.trim().length > 0)
  return {
    blocks: completed.length > 0 ? [...state.blocks, ...completed] : state.blocks,
    pending: parts.at(-1) ?? '',
  }
}

export function resetStreamingMarkdown(text: string): StreamingMarkdownState {
  return appendStreamingMarkdown({ blocks: [], pending: '' }, text)
}
