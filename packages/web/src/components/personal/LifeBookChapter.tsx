import { useState, type FormEvent } from 'react'
import { bookSections, chapterWeave, eventImportance, importanceLabel } from '../../../../server/src/personal/reading.js'
import { api, body, EvidenceList, Field, eventTime, type Data, type LifeEvent, type Work } from './shared.js'
import styles from './Personal.module.css'

export type BookSection = ReturnType<typeof bookSections>[number]
export type ChapterWeaveData = ReturnType<typeof chapterWeave>

export default function LifeBookChapter({
  ch,
  chapterNum,
  w,
  data,
  visibleEvents,
  turns,
  contextFilter,
  topicFilter,
  hasSubFilters,
  view,
  setContextFilter,
  setTopicFilter,
  openEvent,
  openArticle,
  openContext,
  discussPrompt,
  onCompare,
  work,
  busy,
}: {
  ch: BookSection
  chapterNum: number
  w: ChapterWeaveData
  data: Data
  visibleEvents: LifeEvent[]
  turns: ReadonlySet<string>
  contextFilter: string
  topicFilter: string
  hasSubFilters: boolean
  view: 'all' | 'main' | 'turning'
  setContextFilter: (fn: (prev: string) => string) => void
  setTopicFilter: (fn: (prev: string) => string) => void
  openEvent: (id: string) => void
  openArticle: (id: string) => void
  openContext?: (id: string) => void
  discussPrompt?: (text: string) => void
  onCompare: (sliceValue: string) => void
  work?: Work
  busy: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState(ch.title)
  const [editIntro, setEditIntro] = useState(ch.introduction)

  const spanText = w.dateRange
    ? (w.dateRange.start === w.dateRange.end ? w.dateRange.start : `${w.dateRange.start} ~ ${w.dateRange.end}`)
    : '时间跨度未定'

  async function handleSaveChapter(e: FormEvent) {
    e.preventDefault()
    if (!work || !editTitle.trim()) return
    const saved = await work(() => api(`/chapters/${ch.id}`, body({ title: editTitle.trim(), introduction: editIntro.trim() }, 'PATCH')), '阶段信息已更新。')
    if (saved) setEditing(false)
  }

  function buildChapterPrompt() {
    const eventLines = ch.events.slice(0, 6).map(e => `- ${eventTime(e)}「${e.title}」：${e.facts.slice(0, 80)}`).join('\n')
    const turnLines = w.turningPoints.slice(0, 4).map(tp => `- 从「${tp.before}」转向「${tp.after}」${tp.why ? `（${tp.why}）` : ''}`).join('\n')
    const articleLines = w.articles.slice(0, 4).map(a => `- ${a.title}：${a.fact.slice(0, 70)}`).join('\n')
    return [
      `我想结合人生书的「${ch.title}」（${spanText}，共 ${ch.events.length} 件经历）来聊聊。`,
      ch.introduction ? `阶段序言：${ch.introduction}` : '',
      eventLines ? `这一阶段的主要经历：\n${eventLines}` : '',
      turnLines ? `观念转折：\n${turnLines}` : '',
      articleLines ? `沉淀出的认识：\n${articleLines}` : '',
      '请帮我看看：在这个阶段里，我的选择主线和变化在哪里？还有哪些模糊但值得再追问的地方？',
    ].filter(Boolean).join('\n\n')
  }

  return (
    <section className={styles.bookChapter}>
      <div className={styles.bookHeading}>
        <div>
          <p className={styles.kicker}>
            {ch.isChapter ? `第 ${chapterNum} 章` : '未分章阶段'} · {spanText}
          </p>
          <h2>{ch.title}</h2>
        </div>
        <div className={styles.actions}>
          {ch.isChapter && work && (
            <button
              type="button"
              onClick={() => {
                if (editing) setEditing(false)
                else { setEditTitle(ch.title); setEditIntro(ch.introduction); setEditing(true) }
              }}
            >
              {editing ? '取消编辑' : '编辑章节'}
            </button>
          )}
          {discussPrompt && ch.events.length > 0 && (
            <button type="button" disabled={busy} onClick={() => discussPrompt(buildChapterPrompt())}>
              带着这章去聊聊
            </button>
          )}
          {ch.isChapter && (data.chapters.length + data.contexts.length) >= 2 && (
            <button type="button" onClick={() => onCompare(`chapter:${ch.id}`)}>
              对照另一阶段
            </button>
          )}
        </div>
      </div>

      {editing && work && (
        <form className={`${styles.compare} ${styles.form}`} onSubmit={handleSaveChapter}>
          <Field label="阶段标题"><input required maxLength={160} value={editTitle} onChange={e => setEditTitle(e.target.value)} /></Field>
          <Field label="阶段序言"><textarea rows={2} maxLength={2000} value={editIntro} onChange={e => setEditIntro(e.target.value)} /></Field>
          <div className={styles.actions}>
            <button type="submit" className={styles.primary} disabled={busy || !editTitle.trim()}>保存修改</button>
          </div>
        </form>
      )}

      {ch.introduction && <p className={styles.bookIntro}>{ch.introduction}</p>}

      <p className={styles.muted}>
        共 {ch.events.length} 件经历 · {w.contexts.length} 个关联人物/环境 · {w.articles.length} 条沉淀认识 · {w.turningPoints.length} 处观念转折
        {w.experiments.length > 0 ? ` · ${w.experiments.length} 个验证小实验` : ''}
      </p>

      {(w.contexts.length > 0 || w.topics.length > 0 || w.articles.length > 0 || w.turningPoints.length > 0 || w.experiments.length > 0) && (
        <div className={styles.stack}>
          {w.contexts.length > 0 && (
            <div className={styles.segment}>
              <strong>这一阶段的人物与环境（点按可筛选本章经历）</strong>
              <div className={styles.actions}>
                {w.contexts.map(({ card, count }) => (
                  <span key={card.id} className={styles.chipGroup}>
                    <button
                      type="button"
                      aria-pressed={contextFilter === card.id}
                      onClick={() => setContextFilter(prev => prev === card.id ? '' : card.id)}
                    >
                      {card.kind === 'person' ? '人物' : '环境'} · {card.name}{card.role ? `（${card.role}）` : ''} · {count} 事
                    </button>
                    {openContext && (
                      <button type="button" className={styles.link} title={`打开 ${card.name} 的档案卡`} onClick={() => openContext(card.id)}>
                        档案
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {w.topics.length > 0 && (
            <div className={styles.segment}>
              <strong>阶段关键词</strong>
              <div className={styles.actions}>
                {w.topics.map(({ topic, count }) => (
                  <button key={topic} type="button" aria-pressed={topicFilter === topic} onClick={() => setTopicFilter(prev => prev === topic ? '' : topic)}>
                    {topic} · {count}
                  </button>
                ))}
              </div>
            </div>
          )}

          {w.articles.length > 0 && (
            <div className={styles.segment}>
              <strong>这一阶段沉淀出的认识 · {w.articles.length} 条</strong>
              <div className={styles.stack}>
                {w.articles.map(a => {
                  const articleTurns = data.turningPoints[a.id] ?? []
                  return (
                    <div key={a.id} className={styles.compare}>
                      <div className={styles.bookHeading}>
                        <button type="button" className={styles.link} onClick={() => openArticle(a.id)}>{a.title}</button>
                        {articleTurns.length > 0 && <small>{articleTurns.length} 次观念演变</small>}
                      </div>
                      <p className={styles.preserve}>{a.fact}</p>
                      {a.limits && <p className={styles.muted}>边界与反例：{a.limits}</p>}
                      {(articleTurns.length > 0 || a.evidence.length > 0) && (
                        <details className={styles.details}>
                          <summary>查看这条认识的演变与原话依据</summary>
                          {articleTurns.map(tp => (
                            <p key={tp.id} className={styles.preserve}>
                              <small>{tp.date || '时间未定'}</small> 从「{tp.before}」转向「{tp.after}」{tp.why ? `（${tp.why}）` : ''}
                            </p>
                          ))}
                          <EvidenceList evidence={a.evidence} />
                        </details>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {w.turningPoints.length > 0 && (
            <div className={styles.segment}>
              <strong>观念转折 · {w.turningPoints.length} 处</strong>
              {w.turningPoints.map(tp => (
                <div key={tp.id} className={styles.compare}>
                  <small>{tp.date || '时间未定'}</small>
                  <p className={styles.preserve}>从「{tp.before}」转向「{tp.after}」</p>
                  {tp.why && <p className={styles.muted}>转折原因：{tp.why}</p>}
                </div>
              ))}
            </div>
          )}

          {w.experiments.length > 0 && (
            <div className={styles.segment}>
              <strong>关联的自我验证小实验 · {w.experiments.length} 项</strong>
              {w.experiments.map(exp => (
                <div key={exp.id} className={styles.compare}>
                  <small>{({ active: '进行中', validated: '符合判断', refuted: '出现反例', inconclusive: '尚无定论' })[exp.status]}{exp.reviewDate ? ` · 回顾期 ${exp.reviewDate}` : ''}</small>
                  <p><strong>{exp.title}</strong>：{exp.hypothesis}</p>
                  {exp.outcome && <p className={styles.muted}>验证结果：{exp.outcome}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {visibleEvents.map(e => {
        const eContexts = w.contextsByEvent.get(e.id) ?? []
        const eArticles = w.articlesByEvent.get(e.id) ?? []
        const eTurns = w.turnsByEvent.get(e.id) ?? []
        const imp = eventImportance(e, turns)
        const entryClass = imp === 'turning'
          ? `${styles.bookEntry} ${styles.bookEntryTurning}`
          : imp === 'milestone'
            ? `${styles.bookEntry} ${styles.bookEntryMilestone}`
            : styles.bookEntry

        return (
          <article className={entryClass} key={e.id}>
            <p className={styles.kicker}>
              {eventTime(e)}{e.date && e.dateNote ? ` · ${e.date}` : ''} · {importanceLabel[imp]}
            </p>
            <h3><button className={styles.link} type="button" onClick={() => openEvent(e.id)}>{e.title}</button></h3>
            {e.topics?.length ? <p className={styles.muted}>主题：{e.topics.join('、')}</p> : null}
            {eContexts.length > 0 && (
              <div className={styles.actions}>
                {eContexts.map(({ card, direct }) => openContext
                  ? <button type="button" key={card.id} onClick={() => openContext(card.id)}>{card.name}{!direct ? '（关系延伸）' : ''}</button>
                  : <span key={card.id} className={styles.muted}>{card.name}</span>)}
              </div>
            )}
            {e.cause && <p className={styles.preserve}><strong>起因：</strong>{e.cause}</p>}
            <p className={styles.preserve}>{e.facts}</p>
            {e.outlook && <p className={styles.preserve}><strong>当时的想法：</strong>{e.outlook}</p>}
            {(e.prediction || e.outcome) && (
              <div className={e.prediction && e.outcome ? styles.grid : styles.stack}>
                {e.prediction && <div className={styles.compare}><small>当时的预期</small><p className={styles.preserve}>{e.prediction}</p></div>}
                {e.outcome && <div className={styles.compare}><small>实际结果</small><p className={styles.preserve}>{e.outcome}</p></div>}
              </div>
            )}
            {e.impact && <p className={styles.preserve}><strong>记下的影响：</strong>{e.impact}</p>}
            {e.analysis && <p className={styles.muted}><strong>当时或后来的解读：</strong>{e.analysis}</p>}
            {eTurns.map(tp => <p key={tp.id} className={styles.muted}>观点转折：从「{tp.before}」转向「{tp.after}」{tp.why ? `（${tp.why}）` : ''}</p>)}
            {eArticles.length > 0 && <div className={styles.actions}>{eArticles.map(a => <button type="button" key={a.id} onClick={() => openArticle(a.id)}>关联百科 · {a.title}</button>)}</div>}
            {!!e.followups?.length && (
              <details className={styles.details}>
                <summary>后来回访 · {e.followups.length}</summary>
                {e.followups.map(f => (
                  <div key={f.id} className={styles.compare}>
                    <small>{f.date}</small>
                    <p className={styles.preserve}>{f.outcome}</p>
                    {f.reflection && <p className={styles.preserve}>事后回看：{f.reflection}</p>}
                  </div>
                ))}
              </details>
            )}
            <EvidenceList evidence={e.evidence} />
          </article>
        )
      })}

      {!visibleEvents.length && (
        <p className={styles.muted}>
          {!ch.events.length
            ? '这个阶段还没有事件。'
            : hasSubFilters
              ? '当前筛选条件下没有匹配的事件。'
              : view === 'turning'
                ? '这个阶段还没有标记为转折的事件。'
                : '这个阶段还没有标记为大事或转折的事件。'}
        </p>
      )}
    </section>
  )
}
