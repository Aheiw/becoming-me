import { useMemo } from 'react'
import { bookSections, eventImportance, turningEvents } from '../../../../server/src/personal/reading.js'
import { type Data } from './shared.js'
import styles from './Personal.module.css'

export function BookPreview({ data, open }: { data: Data; open: (id?: string) => void }) {
  const sections = useMemo(() => bookSections(data.events, data.chapters), [data.events, data.chapters])
  const turns = useMemo(() => turningEvents(data.turningPoints), [data.turningPoints])
  return (
    <section className={styles.card}>
      <div className={styles.bookHeading}>
        <div>
          <p className={styles.kicker}>人生书 / 目录</p>
          <h2>按阶段读我的人生</h2>
        </div>
        <button className={styles.primary} type="button" onClick={() => open()}>打开人生书</button>
      </div>
      {sections.length ? (
        <div className={styles.bookIndex}>
          {sections.map(ch => {
            const major = ch.events.filter(e => eventImportance(e, turns) !== 'regular').length
            const dated = ch.events.map(e => e.date).filter(Boolean).sort()
            const span = dated.length ? (dated[0] === dated[dated.length - 1] ? dated[0] : `${dated[0]} ~ ${dated[dated.length - 1]}`) : ''
            return (
              <button key={ch.id} type="button" onClick={() => open(ch.id)}>
                <strong>{ch.title}</strong>
                <small>{span ? `${span} · ` : ''}{ch.events.length} 个事件{major ? ` · ${major} 个大事或转折` : ''}</small>
              </button>
            )
          })}
        </div>
      ) : (
        <p className={styles.muted}>还没有章节或事件。记下第一件事之后，这里会出现目录。</p>
      )}
    </section>
  )
}
