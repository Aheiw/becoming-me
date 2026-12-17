export type PersistedMessage = { role: 'assistant' | 'user'; content: string; createdAt: string }

export function hasPersistedTurn(messages: PersistedMessage[], userText: string, sentAt: string): boolean {
  const startedAt = Date.parse(sentAt)
  if (!Number.isFinite(startedAt)) return false
  return messages.some(message =>
    message.role === 'user' &&
    message.content === userText &&
    Number.isFinite(Date.parse(message.createdAt)) &&
    Date.parse(message.createdAt) >= startedAt,
  )
}
