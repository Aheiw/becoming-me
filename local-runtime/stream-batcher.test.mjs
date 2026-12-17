import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createStreamBatcher } from '../packages/web/src/components/personal/streamBatcher.ts'

test('coalesces many deltas into one UI flush while preserving exact text', async () => {
  const flushed = []
  const batcher = createStreamBatcher(value => flushed.push(value), 10)
  for (const part of ['你', '好', '，', '世界']) batcher.append(part)
  assert.deepEqual(flushed, [])
  assert.equal(batcher.snapshot(), '你好，世界')
  await delay(20)
  assert.deepEqual(flushed, ['你好，世界'])
  batcher.dispose()
})

test('replace and reset flush immediately and dispose cancels pending work', async () => {
  const flushed = []
  const batcher = createStreamBatcher(value => flushed.push(value), 20)
  batcher.append('旧')
  batcher.replace('新')
  assert.deepEqual(flushed, ['新'])
  batcher.reset()
  assert.deepEqual(flushed, ['新', ''])
  batcher.append('不会再次刷新')
  batcher.dispose()
  await delay(30)
  assert.deepEqual(flushed, ['新', ''])
})
