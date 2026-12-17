import { useMemo, useRef, useState, type FormEvent } from 'react'
import { bookSections, chapterWeave, eventImportance, turningEvents } from '../../../../server/src/personal/reading.js'
import { api, body, Empty, Field, Page, type Data, type LifeEvent, type OpenComparison, type Work } from './shared.js'
import LifeBookChapter, { type ChapterWeaveData } from './LifeBookChapter.js'
import SliceCompare from './SliceCompare.js'
import styles from './Personal.module.css'

export default function LifeBook({
  data,
  target,
  open,
  openEvent,
  openArticle,
  openContext,
  discuss,
  discussPrompt,
  work,
  busy,
}: {
  data: Data
  target?: string
  open: (id?: string) => void
  openEvent: (id: string) => void
  openArticle: (id: string) => void
  openContext?: (id: string) => void
  discuss: OpenComparison
  discussPrompt?: (text: string) => void
  work?: Work
  busy: boolean
}) {
  const [view, setView] = useState<'all' | 'main' | 'turning'>('all')
  const [searchText, setSearchText] = useState('')
  const [contextFilter, setContextFilter] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [creatingChapter, setCreatingChapter] = useState(false)
  const [newChapterTitle, setNewChapterTitle] = useState('')
  const [newChapterIntro, setNewChapterIntro] = useState('')
  const [compareOpen, setCompareOpen] = useState(false)
  const [comparePreselect, setComparePreselect] = useState<string>()
  const compareRef = useRef<HTMLDetailsElement>(null)

  const sections = useMemo(() => bookSections(data.events, data.chapters), [data.events, data.chapters])
  const turns = useMemo(() => turningEvents(data.turningPoints), [data.turningPoints])
  const experiments = data.experiments ?? []
  const weaves = useMemo(
    () => new Map(sections.map(ch => [ch.id, chapterWeave(ch.events, data.contexts, data.articles, data.turningPoints, experiments)])),
    [sections, data.contexts, data.articles, data.turningPoints, experiments],
  )

  const activeIndex = target ? sections.findIndex(ch => ch.id === target) : -1
  const active = activeIndex >= 0 ? sections[activeIndex] : undefined
  const prevSection = activeIndex > 0 ? sections[activeIndex - 1] : undefined
  const nextSection = activeIndex >= 0 && activeIndex < sections.length - 1 ? sections[activeIndex + 1] : undefined

  const query = searchText.trim().toLowerCase()
  const includesScope = (e: LifeEvent) => view === 'all' || (view === 'turning' ? eventImportance(e, turns) === 'turning' : eventImportance(e, turns) !== 'regular')
  const matchesFilters = (e: LifeEvent, w: ChapterWeaveData) => {
    if (!includesScope(e)) return false
    if (topicFilter && !e.topics?.includes(topicFilter)) return false
    if (contextFilter && !(w.contextsByEvent.get(e.id) ?? []).some(c => c.card.id === contextFilter)) return false
    if (query) {
      const ctxNames = (w.contextsByEvent.get(e.id) ?? []).map(c => c.card.name).join(' ')
      const artNames = (w.articlesByEvent.get(e.id) ?? []).map(a => `${a.title} ${a.fact}`).join(' ')
      const hay = [e.title, e.cause, e.facts, e.outlook, e.outcome, e.impact, e.analysis, ...(e.topics ?? []), ctxNames, artNames].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  }

  const clearFilters = () => { setSearchText(''); setContextFilter(''); setTopicFilter('') }
  const activeContextName = contextFilter ? data.contexts.find(c => c.id === contextFilter)?.name : undefined
  const hasSubFilters = Boolean(query || contextFilter || topicFilter)

  async function handleCreateChapter(e: FormEvent) {
    e.preventDefault()
    if (!work || !newChapterTitle.trim()) return
    const created = await work(() => api<{ id: string }>('/chapters', body({ title: newChapterTitle.trim(), introduction: newChapterIntro.trim() })), '已新增人生阶段。')
    if (created) {
      setNewChapterTitle(''); setNewChapterIntro(''); setCreatingChapter(false); open(created.id)
    }
  }

  const shownSections = active ? [active] : sections
  const anyVisibleEvents = shownSections.some(ch => ch.events.some(e => matchesFilters(e, weaves.get(ch.id)!)))

  return (
    <Page
      kicker="人生书 / 阅读模式"
      title="我的人生书"
      hint="按阶段连贯地读：把经历、当时的人与环境、后来沉淀出的认识和观念转折放在同一章里。"
      actions={work && (
        <button type="button" onClick={() => setCreatingChapter(v => !v)}>
          {creatingChapter ? '收起新建阶段' : '+ 新建阶段'}
        </button>
      )}
    >
      {creatingChapter && work && (
        <form className={`${styles.card} ${styles.form}`} onSubmit={handleCreateChapter}>
          <h3>新建人生阶段</h3>
          <Field label="阶段名称"><input required maxLength={160} placeholder="例如：初入职场的两年 / 2024 独立探索期" value={newChapterTitle} onChange={e => setNewChapterTitle(e.target.value)} /></Field>
          <Field label="阶段序言（可选）"><textarea rows={2} maxLength={2000} placeholder="概括这一阶段的背景、心境或主线" value={newChapterIntro} onChange={e => setNewChapterIntro(e.target.value)} /></Field>
          <div className={styles.actions}>
            <button type="submit" className={styles.primary} disabled={busy || !newChapterTitle.trim()}>保存阶段</button>
            <button type="button" onClick={() => setCreatingChapter(false)}>取消</button>
          </div>
        </form>
      )}

      <div className={styles.bookLayout}>
        <nav aria-label="人生书目录" className={`${styles.card} ${styles.bookNav}`}>
          <div className={styles.bookHeading}>
            <h2>目录</h2>
            <small>{sections.length} 章</small>
          </div>
          <div className={styles.list}>
            <button type="button" aria-pressed={!active} onClick={() => { clearFilters(); open() }}>
              <strong>全书总览</strong>
              <small>{data.events.length} 事件 · {data.articles.filter(a => !a.deleted).length} 条认识</small>
            </button>
            {sections.map(ch => {
              const w = weaves.get(ch.id)!
              const span = w.dateRange ? (w.dateRange.start === w.dateRange.end ? w.dateRange.start.slice(0, 7) : `${w.dateRange.start.slice(0, 7)} ~ ${w.dateRange.end.slice(0, 7)}`) : ''
              return (
                <button key={ch.id} type="button" aria-pressed={active?.id === ch.id} onClick={() => { clearFilters(); open(ch.id) }}>
                  <strong>{ch.title}</strong>
                  <small>{span ? `${span} · ` : ''}{ch.events.length} 事{w.articles.length ? ` · ${w.articles.length} 认识` : ''}{w.turningPoints.length ? ` · ${w.turningPoints.length} 转折` : ''}</small>
                </button>
              )
            })}
          </div>
        </nav>

        <div className={`${styles.card} ${styles.bookPaper}`}>
          <div className={styles.bookToolbar}>
            <div className={styles.actions} role="group" aria-label="阅读范围">
              <button type="button" aria-pressed={view === 'all'} onClick={() => setView('all')}>全部经历</button>
              <button type="button" aria-pressed={view === 'main'} onClick={() => setView('main')}>大事和转折</button>
              <button type="button" aria-pressed={view === 'turning'} onClick={() => setView('turning')}>只看转折</button>
            </div>
            <input
              type="search"
              className={styles.bookSearch}
              value={searchText}
              maxLength={120}
              placeholder="书内筛选：事件、人物、想法或主题…"
              aria-label="书内筛选"
              onChange={e => setSearchText(e.target.value)}
            />
          </div>

          {hasSubFilters && (
            <div className={styles.banner}>
              <span>当前筛选：{[activeContextName && `人物/环境「${activeContextName}」`, topicFilter && `主题「${topicFilter}」`, query && `关键词「${searchText.trim()}」`].filter(Boolean).join(' · ')}</span>
              <button type="button" onClick={clearFilters}>清除筛选</button>
            </div>
          )}

          {!sections.length && <Empty>还没有可以读的事件。<button type="button" onClick={() => openEvent('')}>去事件簿</button></Empty>}

          {shownSections.map((ch, idx) => {
            const w = weaves.get(ch.id)!
            return (
              <LifeBookChapter
                key={ch.id}
                ch={ch}
                chapterNum={active ? activeIndex + 1 : idx + 1}
                w={w}
                data={data}
                visibleEvents={ch.events.filter(e => matchesFilters(e, w))}
                turns={turns}
                contextFilter={contextFilter}
                topicFilter={topicFilter}
                hasSubFilters={hasSubFilters}
                view={view}
                setContextFilter={setContextFilter}
                setTopicFilter={setTopicFilter}
                openEvent={openEvent}
                openArticle={openArticle}
                openContext={openContext}
                discussPrompt={discussPrompt}
                onCompare={sliceVal => {
                  setComparePreselect(sliceVal)
                  setCompareOpen(true)
                  window.setTimeout(() => compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40)
                }}
                work={work}
                busy={busy}
              />
            )
          })}

          {!anyVisibleEvents && (hasSubFilters || view !== 'all') && (
            <div className={styles.actions}>
              {hasSubFilters && <button type="button" onClick={clearFilters}>清除筛选条件</button>}
              {view !== 'all' && <button type="button" onClick={() => setView('all')}>查看全部事件</button>}
            </div>
          )}

          {active && (
            <div className={`${styles.segment} ${styles.bookHeading}`}>
              <div className={styles.actions}>
                {prevSection && <button type="button" onClick={() => { clearFilters(); open(prevSection.id) }}>← 上一章：{prevSection.title}</button>}
                <button type="button" onClick={() => { clearFilters(); open() }}>返回全书</button>
              </div>
              {nextSection && <button type="button" className={styles.primary} onClick={() => { clearFilters(); open(nextSection.id) }}>下一章：{nextSection.title} →</button>}
            </div>
          )}
        </div>
      </div>

      <details ref={compareRef} open={compareOpen} onToggle={e => setCompareOpen(e.currentTarget.open)} className={styles.details}>
        <summary>按阶段或环境对照变化（哪些地方变了、哪些没变）</summary>
        <SliceCompare data={data} defaultKind="chapter" preselectA={comparePreselect} discuss={discuss} openEvent={openEvent} openArticle={openArticle} busy={busy} />
      </details>
    </Page>
  )
}
