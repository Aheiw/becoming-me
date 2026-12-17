// Synthetic algorithmic benchmark only: counts source characters passed to
// Markdown parsing. It deliberately does not claim browser/runtime speedup.
import { appendStreamingMarkdown } from '../packages/web/src/components/personal/streamingMarkdown.ts'

const text = Array.from({ length: 240 }, (_, i) => `段落${i}：${'内容和说明'.repeat(45)}`).join('\n\n')
const chunkSize = 128
let oldPrefix = ''
let oldStreamingParserInputChars = 0
let state = { blocks: [], pending: '' }
let incrementalStreamingParserInputChars = 0
let flushes = 0

for (let i = 0; i < text.length; i += chunkSize) {
  const chunk = text.slice(i, i + chunkSize)
  oldPrefix += chunk
  oldStreamingParserInputChars += oldPrefix.length

  const previousBlockCount = state.blocks.length
  state = appendStreamingMarkdown(state, chunk)
  for (const block of state.blocks.slice(previousBlockCount)) {
    incrementalStreamingParserInputChars += block.length
  }
  incrementalStreamingParserInputChars += state.pending.length
  flushes++
}

const finalFullMessageParseChars = text.length
const oldTotalParserInputChars = oldStreamingParserInputChars + finalFullMessageParseChars
const incrementalTotalParserInputChars = incrementalStreamingParserInputChars + finalFullMessageParseChars

console.log(JSON.stringify({
  metric: 'characters passed to Markdown parsing; not elapsed time',
  totalCharacters: text.length,
  paragraphs: 240,
  flushes,
  chunkSize,
  oldStreamingParserInputChars,
  incrementalStreamingParserInputChars,
  finalFullMessageParseChars,
  oldTotalParserInputChars,
  incrementalTotalParserInputChars,
  parserInputReductionPercent: Number(((1 - incrementalTotalParserInputChars / oldTotalParserInputChars) * 100).toFixed(2)),
}, null, 2))
