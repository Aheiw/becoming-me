import { useEffect, useMemo, useRef, useState } from 'react'
import { api, EvidenceList, eventTime, type Data, type Evidence, type Tab, type Work } from './shared.js'
import styles from './Personal.module.css'

type SearchResult = {
  mode: 'keyword' | 'hybrid'
  hits: { id: string; sourceId: string; title: string; kind: 'event' | 'article' | 'context' | 'analysis'; text: string; evidence: Evidence[] }[]
}

export type QuickNavItem = { id: Tab; title: string; hint: string; count?: number }

export default function QuickSearch({
  open,
  onClose,
  data,
  navItems,
  go,
  work,
}: {
  open: boolean
  onClose: () => void
  data?: Data
  navItems: QuickNavItem[]
  go: (tab: Tab, id?: string) => void
  work: Work
}) {
  const [query, setQuery] = useState('')
  const [deepResult, setDeepResult] = useState<SearchResult>()
  const [searching, setSearching] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    setDeepResult(undefined)
    const restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const id = window.setTimeout(() => inputRef.current?.focus(), 20)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { closeRef.current(); return }
      if (e.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const focusable = [...dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter(element => !element.matches(':disabled') && !element.closest('[hidden], [aria-hidden="true"], details:not([open])'))
      if (!focusable.length) { e.preventDefault(); dialog.focus(); return }
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault(); first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('keydown', onKey)
      if (restoreFocus?.isConnected) restoreFocus.focus()
    }
  }, [open])

  const localMatches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !data) return []
    const hits: { key: string; kindLabel: string; title: string; meta: string; tab: Tab; id?: string }[] = []

    for (const ch of data.chapters) {
      if (ch.title.toLowerCase().includes(q) || ch.introduction.toLowerCase().includes(q)) {
        hits.push({ key: `ch:${ch.id}`, kindLabel: '人生书章节', title: ch.title, meta: ch.introduction.slice(0, 60) || '人生阶段', tab: 'book', id: ch.id })
      }
    }
    for (const a of data.articles) {
      if (a.deleted) continue
      if (a.title.toLowerCase().includes(q) || a.fact.toLowerCase().includes(q) || (a.limits ?? '').toLowerCase().includes(q)) {
        hits.push({ key: `art:${a.id}`, kindLabel: '百科条目', title: a.title, meta: a.fact.slice(0, 72), tab: 'articles', id: a.id })
      }
    }
    for (const e of data.events) {
      const hay = [e.title, e.facts, e.outlook, e.impact, ...(e.topics ?? [])].filter(Boolean).join(' ').toLowerCase()
      if (hay.includes(q)) {
        hits.push({ key: `ev:${e.id}`, kindLabel: '事件', title: e.title, meta: `${eventTime(e)} · ${e.facts.slice(0, 56)}`, tab: 'events', id: e.id })
      }
    }
    for (const c of data.contexts) {
      const hay = [c.name, c.role, c.period, c.description, ...(c.aliases ?? [])].filter(Boolean).join(' ').toLowerCase()
      if (hay.includes(q)) {
        hits.push({ key: `ctx:${c.id}`, kindLabel: c.kind === 'person' ? '人物' : '环境', title: c.name, meta: [c.role, c.period].filter(Boolean).join(' · ') || '档案卡', tab: 'contexts', id: c.id })
      }
    }
    for (const p of data.proposals) {
      if (p.status !== 'pending') continue
      if (p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q)) {
        hits.push({ key: `prop:${p.id}`, kindLabel: '收件箱', title: p.title, meta: p.content.slice(0, 60), tab: 'inbox', id: p.id })
      }
    }
    for (const d of data.dreams) {
      if (d.title.toLowerCase().includes(q)) {
        hits.push({ key: `drm:${d.id}`, kindLabel: '梦境', title: d.title, meta: d.date || '梦境记录', tab: 'dreams' })
      }
    }
    return hits.slice(0, 14)
  }, [query, data])

  if (!open) return null

  const jump = (tab: Tab, id?: string) => {
    onClose()
    go(tab, id)
  }

  async function runDeepSearch() {
    const trimmed = query.trim()
    if (!trimmed) return
    setSearching(true)
    try {
      const r = await work(() => api<SearchResult>(`/search?q=${encodeURIComponent(trimmed)}`))
      if (r) setDeepResult(r)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={dialogRef} className={styles.modalPanel} role="dialog" aria-modal="true" aria-label="快速跳转与全局检索" tabIndex={-1}>
        <div className={styles.modalHeader}>
          <strong>快速跳转与全局检索</strong>
          <button type="button" onClick={onClose}>关闭 (Esc)</button>
        </div>
        <form className={styles.search} onSubmit={e => { e.preventDefault(); void runDeepSearch() }}>
          <input
            ref={inputRef}
            value={query}
            maxLength={300}
            placeholder="搜事件、百科、人物环境、章节，或按回车深搜原话…"
            aria-label="搜索全部工作台资料"
            onChange={e => setQuery(e.target.value)}
          />
          <button type="submit" className={styles.primary} disabled={searching || !query.trim()}>
            {searching ? '深搜中…' : '深搜原话'}
          </button>
        </form>

        {!query.trim() && (
          <div className={styles.stack}>
            <small>工作台模块直达</small>
            <div className={styles.quickGrid}>
              {navItems.map(item => (
                <button key={item.id} type="button" className={styles.quickItem} onClick={() => jump(item.id)}>
                  <span className={styles.quickItemTop}>
                    <strong>{item.title}</strong>
                    {typeof item.count === 'number' && <span className={styles.countPill}>{item.count}</span>}
                  </span>
                  <small>{item.hint}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {query.trim() && (
          <div className={styles.stack}>
            <small>本地即时匹配 · {localMatches.length} 条</small>
            {localMatches.length > 0 ? (
              <div className={styles.list}>
                {localMatches.map(hit => (
                  <button key={hit.key} type="button" onClick={() => jump(hit.tab, hit.id)}>
                    <span className={styles.quickItemTop}>
                      <strong>{hit.title}</strong>
                      <span className={styles.countPill}>{hit.kindLabel}</span>
                    </span>
                    {hit.meta && <small>{hit.meta}</small>}
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.muted}>没有直接标题或正文命中，可以点右侧「深搜原话」进行语义与全文检索。</p>
            )}
          </div>
        )}

        {deepResult && (
          <div className={styles.stack}>
            <small>深度检索（{deepResult.mode === 'hybrid' ? '本地语义＋关键词' : '关键词检索'}）· {deepResult.hits.length} 条</small>
            {deepResult.hits.length ? (
              deepResult.hits.map(hit => (
                <div className={styles.compare} key={hit.id}>
                  <button
                    className={styles.link}
                    type="button"
                    onClick={() => jump(hit.kind === 'event' ? 'events' : hit.kind === 'article' ? 'articles' : hit.kind === 'context' ? 'contexts' : 'inbox', hit.sourceId)}
                  >
                    {hit.title}
                  </button>
                  <p className={styles.preserve}>{hit.text.slice(0, 220)}{hit.text.length > 220 && '…'}</p>
                  <EvidenceList evidence={hit.evidence} />
                </div>
              ))
            ) : (
              <p className={styles.muted}>深度检索没有找到相关材料。试试事情、人物或主题的另一种说法。</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
