import assert from 'node:assert/strict'
import test from 'node:test'
import { hasPersistedTurn } from '../packages/web/src/components/personal/chatRecovery.ts'

test('recognizes the exact newly persisted user turn', () => {
  assert.equal(hasPersistedTurn([
    { role: 'user', content: '同一句话', createdAt: '2026-12-16T10:00:00.000Z' },
    { role: 'assistant', content: '旧回复', createdAt: '2026-12-16T10:00:00.001Z' },
    { role: 'user', content: '同一句话', createdAt: '2026-12-17T10:00:00.000Z' },
  ], '同一句话', '2026-12-17T09:59:59.000Z'), true)
})

test('does not confuse older identical messages or different text with persistence', () => {
  const history = [{ role: 'user', content: '已存在的相同内容', createdAt: '2026-12-16T10:00:00.000Z' }]
  assert.equal(hasPersistedTurn(history, '已存在的相同内容', '2026-12-17T10:00:00.000Z'), false)
  assert.equal(hasPersistedTurn(history, '本次不同内容', '2026-12-16T09:59:00.000Z'), false)
  assert.equal(hasPersistedTurn(history, '已存在的相同内容', 'not-a-date'), false)
})
