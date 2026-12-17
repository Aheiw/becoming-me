import assert from 'node:assert/strict'
import test from 'node:test'
import { appendStreamingMarkdown, resetStreamingMarkdown } from '../src/components/personal/streamingMarkdown.js'

test('keeps an unfinished markdown block mutable until a blank-line boundary arrives', () => {
  const first = resetStreamingMarkdown('# Heading\n\nFirst paragraph')
  assert.deepEqual(first, {
    blocks: ['# Heading\n'],
    pending: 'First paragraph',
  })

  const second = appendStreamingMarkdown(first, '\n\n- one\n- two')
  assert.deepEqual(second, {
    blocks: ['# Heading\n', 'First paragraph\n'],
    pending: '- one\n- two',
  })
})

test('supports boundaries split across stream chunks and CRLF input', () => {
  const first = resetStreamingMarkdown('First\r\n')
  assert.deepEqual(first, { blocks: [], pending: 'First\r\n' })

  const second = appendStreamingMarkdown(first, '\r\nSecond')
  assert.deepEqual(second, { blocks: ['First\r\n'], pending: 'Second' })
})

test('a long paragraph stays pending and reset rebuilds the state', () => {
  const pending = resetStreamingMarkdown('A'.repeat(1000))
  assert.deepEqual(pending, { blocks: [], pending: 'A'.repeat(1000) })

  const reset = resetStreamingMarkdown('Replacement\n\nTail')
  assert.deepEqual(reset, { blocks: ['Replacement\n'], pending: 'Tail' })
})

test('ignores empty blocks while retaining text after repeated blank lines', () => {
  const state = resetStreamingMarkdown('First\n\n\nSecond\n\n')
  assert.deepEqual(state, { blocks: ['First\n', 'Second\n'], pending: '' })
})

test('preserves indentation in the next paragraph across blank-line boundaries', () => {
  const text = 'intro\n\n  - literal-indented text'
  const expected = {
    blocks: ['intro\n'],
    pending: '  - literal-indented text',
  }
  assert.deepEqual(resetStreamingMarkdown(text), expected)
  assert.deepEqual(appendStreamingMarkdown(
    resetStreamingMarkdown('intro\n'),
    '\n  - literal-indented text',
  ), expected)
  assert.deepEqual(appendStreamingMarkdown(
    resetStreamingMarkdown('intro\n\n  '),
    '- literal-indented text',
  ), expected)
})
