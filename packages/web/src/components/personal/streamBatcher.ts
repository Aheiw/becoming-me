export type StreamBatcher = {
  append: (part: string) => void
  replace: (value: string) => void
  snapshot: () => string
  reset: () => void
  flush: () => void
  dispose: () => void
}

export function createStreamBatcher(onFlush: (value: string) => void, intervalMs = 50): StreamBatcher {
  let value = ''
  let timer: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    onFlush(value)
  }
  const schedule = () => {
    if (timer !== null) return
    timer = setTimeout(flush, intervalMs)
  }

  return {
    append(part) {
      value += part
      schedule()
    },
    replace(next) {
      value = next
      flush()
    },
    snapshot: () => value,
    reset() {
      value = ''
      flush()
    },
    flush,
    dispose() {
      if (timer !== null) clearTimeout(timer)
      timer = null
    },
  }
}
