import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { appendStreamingMarkdown, resetStreamingMarkdown } from '../packages/web/src/components/personal/streamingMarkdown.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../packages/web')
const webRequire = createRequire(resolve(root, 'package.json'))
const React = webRequire('react')
const { renderToStaticMarkup } = webRequire('react-dom/server')
const react = (await import(pathToFileURL(webRequire.resolve('@vitejs/plugin-react')).href)).default
const { createServer } = await import(pathToFileURL(webRequire.resolve('vite')).href)
let vite
let SimpleMarkdown
let StreamingMarkdown

before(async () => {
  vite = await createServer({
    configFile: false,
    root,
    plugins: [react()],
    optimizeDeps: { noDiscovery: true, entries: [] },
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  ;({ default: SimpleMarkdown, StreamingMarkdown } = await vite.ssrLoadModule('/src/components/SimpleMarkdown.tsx'))
})

after(async () => {
  await vite?.close()
})

function renderWhole(text) {
  return renderToStaticMarkup(React.createElement(SimpleMarkdown, { children: text }))
}

function renderIncremental(chunks) {
  let state = resetStreamingMarkdown('')
  for (const chunk of chunks) state = appendStreamingMarkdown(state, chunk)
  return renderToStaticMarkup(React.createElement(StreamingMarkdown, state))
}

test('streaming markdown preserves the original DOM for varied content and chunk boundaries', () => {
  const samples = [
    '# Heading\n\nParagraph with **bold**.\n\n- first\n- second\n\n| A | B |\n|---|---|\n| one | two |\n\n> quotation',
    'intro\n\n  - literal-indented text\n\n  # literal heading',
    'first\r\n\r\nsecond\r\n\r\n\r\nthird',
  ]

  for (const text of samples) {
    const expected = renderWhole(text)
    assert.equal(renderIncremental([text]), expected, 'single-chunk stream should match whole-message markup')
    assert.equal(renderIncremental([...text]), expected, 'one-character chunks should match whole-message markup')
    for (let split = 0; split <= text.length; split++) {
      assert.equal(
        renderIncremental([text.slice(0, split), text.slice(split)]),
        expected,
        `split at UTF-16 offset ${split} should match whole-message markup`,
      )
    }
  }
})
