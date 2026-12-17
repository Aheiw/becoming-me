import { afterEach, expect, it, vi } from 'vitest'
import type { Db } from '../types.js'
import { recallChat } from './chatRecall.js'

afterEach(() => vi.unstubAllEnvs())

it('keeps emoji intact when a long-chat chunk boundary falls inside a surrogate pair', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '0')
  const content = `${'x'.repeat(539)}🙂x青绿薄荷计划`
  const result = await recallChat(
    {} as Db,
    'synthetic-user',
    [{ id: 'synthetic-turn', role: 'user', content, createdAt: new Date('2025-01-01T00:00:00.000Z') }],
    '青绿薄荷',
    '',
    new AbortController().signal,
  )

  const quote = result.hits[0]?.evidence[0]?.quote ?? ''
  expect(quote).toContain('🙂x青绿薄荷')
  expect([...quote].every(character => {
    const codePoint = character.codePointAt(0)!
    return codePoint < 0xd800 || codePoint > 0xdfff
  })).toBe(true)
})
