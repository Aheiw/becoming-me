import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { StreamingMarkdown } from '../SimpleMarkdown.js'
import { createStreamBatcher, type StreamBatcher } from './streamBatcher.js'
import { appendStreamingMarkdown, resetStreamingMarkdown, type StreamingMarkdownState } from './streamingMarkdown.js'
import styles from './Personal.module.css'

export type StreamingAssistantHandle = {
  append: (text: string) => void
  replace: (text: string) => void
}

const StreamingAssistant = forwardRef<StreamingAssistantHandle, {
  dream: boolean
  hidden: boolean
  bottom: RefObject<HTMLDivElement | null>
}>(function StreamingAssistant({ dream, hidden, bottom }, ref) {
  const [markdown, setMarkdown] = useState<StreamingMarkdownState>({ blocks: [], pending: '' })
  const markdownRef = useRef(markdown)
  const sourceRef = useRef('')
  const acceptSnapshot = useRef<(text: string) => void>(() => undefined)
  acceptSnapshot.current = text => {
    if (text.startsWith(sourceRef.current)) {
      markdownRef.current = appendStreamingMarkdown(markdownRef.current, text.slice(sourceRef.current.length))
    } else {
      markdownRef.current = resetStreamingMarkdown(text)
    }
    sourceRef.current = text
    setMarkdown(markdownRef.current)
  }

  const batcher = useRef<StreamBatcher | null>(null)
  if (!batcher.current) batcher.current = createStreamBatcher(value => acceptSnapshot.current(value))
  useImperativeHandle(ref, () => ({
    append: part => batcher.current?.append(part),
    replace: text => batcher.current?.replace(text),
  }), [])
  useEffect(() => () => batcher.current?.dispose(), [])
  useEffect(() => {
    if (!hidden && (markdown.pending || markdown.blocks.length > 0)) {
      bottom.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [markdown, bottom, hidden])

  if (markdown.blocks.length === 0 && !markdown.pending) return null
  return <article className={styles.assistantMessage} aria-label="AI 正在回复" aria-live="polite">
    <small>AI 分析搭档{dream && ' · 梦境讨论'}</small>
    <StreamingMarkdown blocks={markdown.blocks} pending={markdown.pending} />
  </article>
})

export default StreamingAssistant
