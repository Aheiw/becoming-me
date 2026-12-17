import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import SimpleMarkdown from '../SimpleMarkdown.js'
import { createStreamBatcher, type StreamBatcher } from './streamBatcher.js'
import styles from './Personal.module.css'

export type StreamingAssistantHandle = {
  append: (text: string) => void
  replace: (text: string) => void
  snapshot: () => string
}

const StreamingAssistant = forwardRef<StreamingAssistantHandle, {
  turnId: string
  dream: boolean
  hidden: boolean
  bottom: RefObject<HTMLDivElement | null>
}>(function StreamingAssistant({ turnId, dream, hidden, bottom }, ref) {
  const [content, setContent] = useState('')
  const batcher = useRef<StreamBatcher | null>(null)
  if (!batcher.current) batcher.current = createStreamBatcher(setContent)
  useImperativeHandle(ref, () => ({
    append: part => batcher.current?.append(part),
    replace: next => batcher.current?.replace(next),
    snapshot: () => batcher.current?.snapshot() ?? '',
  }), [])
  useEffect(() => {
    batcher.current?.reset()
    return () => batcher.current?.dispose()
  }, [turnId])
  useEffect(() => {
    if (!hidden) bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [content, bottom, hidden])

  if (!content) return null
  return <article className={styles.assistantMessage} aria-label="AI 正在回复" aria-live="polite">
    <small>AI 分析搭档{dream && ' · 梦境讨论'}</small>
    <SimpleMarkdown>{content}</SimpleMarkdown>
  </article>
})

export default StreamingAssistant
