import { useEffect, useMemo, useRef, useState } from 'react'
import { interviewHistoryRequest } from '../../lib/interviewHistory.js'
import { day } from './shared.js'
import { calendarDateForKey } from './calendarNavigation.js'
import styles from './Personal.module.css'

type CalendarEntry = { date: string; batchId: string; index: number; filename: string | null; characters: number }
const number = (value: number) => value.toLocaleString('zh-CN')
const levels = ['0 字', '1–199 字', '200–499 字', '500–999 字', '1,000 字以上']
function heat(count: number) { return count < 1 ? 0 : count < 200 ? 1 : count < 500 ? 2 : count < 1000 ? 3 : 4 }

export default function JournalCalendar({ version, openEntry }: { version: number; openEntry: (batchId: string, index: number) => void }) {
  const [month, setMonth] = useState(() => day().slice(0, 7))
  const [selected, setSelected] = useState('')
  const [focusedDate, setFocusedDate] = useState(() => day().slice(0, 10))
  const [result, setResult] = useState<{ month: string; version: number; entries: CalendarEntry[] }>()
  const [error, setError] = useState(''), [attempt, retry] = useState(0)
  const dayButtons = useRef(new Map<string, HTMLButtonElement>())
  const focusAfterLoad = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    interviewHistoryRequest<{ entries: CalendarEntry[] }>(`/diary-calendar?month=${encodeURIComponent(month)}`, { signal: controller.signal }).then(({ entries }) => {
      if (!controller.signal.aborted) setResult({ month, version, entries })
    }).catch(err => { if (!controller.signal.aborted) setError((err as Error).message) })
    return () => controller.abort()
  }, [month, version, attempt])
  const ready = result?.month === month && result.version === version
  const byDay = useMemo(() => {
    const map = new Map<string, { entries: CalendarEntry[]; characters: number }>()
    if (ready) for (const entry of result.entries) {
      const group = map.get(entry.date) ?? { entries: [], characters: 0 }
      group.entries.push(entry); group.characters += entry.characters; map.set(entry.date, group)
    }
    return map
  }, [ready, result])
  const today = day()
  const first = new Date(`${month}-01T00:00:00Z`)
  const next = new Date(first); next.setUTCMonth(first.getUTCMonth() + 1); next.setUTCDate(0)
  const leading = (first.getUTCDay() + 6) % 7
  const daysInMonth = next.getUTCDate()
  const weekCount = Math.ceil((leading + daysInMonth) / 7)
  const picked = byDay.get(selected)
  useEffect(() => {
    if (!ready || !focusAfterLoad.current) return
    focusAfterLoad.current = false
    dayButtons.current.get(focusedDate)?.focus()
  }, [ready, focusedDate])
  function move(offset: number) {
    const current = new Date(`${focusedDate}T00:00:00Z`)
    const target = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1))
    target.setUTCDate(Math.min(current.getUTCDate(), new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()))
    setFocusedDate(target.toISOString().slice(0, 10))
    setError(''); setSelected(''); setMonth(target.toISOString().slice(0, 7))
  }
  function handleDayKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, date: string) {
    const target = calendarDateForKey(date, event.key)
    if (!target) return
    event.preventDefault()
    focusDate(new Date(`${target}T00:00:00Z`))
  }
  function focusDate(date: Date) {
    const value = date.toISOString().slice(0, 10)
    setFocusedDate(value)
    setSelected(value)
    const targetMonth = value.slice(0, 7)
    if (targetMonth !== month) {
      focusAfterLoad.current = true
      setError('')
      setMonth(targetMonth)
    } else {
      dayButtons.current.get(value)?.focus()
    }
  }
  return <section className={styles.card} aria-label="日记月历">
    <div className={styles.bookHeading}>
      <h2>{first.getUTCFullYear()} 年 {first.getUTCMonth() + 1} 月</h2>
      <div className={styles.actions}>
        <button type="button" onClick={() => move(-1)} aria-label="上个月">‹</button>
        <button type="button" onClick={() => { setError(''); setSelected(''); setFocusedDate(today); setMonth(today.slice(0, 7)); if (error) retry(n => n + 1) }}>本月</button>
        <button type="button" onClick={() => move(1)} aria-label="下个月">›</button>
      </div>
    </div>
    {error ? <p role="alert" className={styles.error}>{error} <button type="button" onClick={() => { setError(''); retry(n => n + 1) }}>重试</button></p>
      : !ready && <p role="status" className={styles.muted}>正在读取这个月的记录…</p>}
    <div className={styles.journalCalendarGrid} role="grid" aria-label={`${month} 日记日历`}>
      <div className={styles.journalCalendarRow} role="row">
        {['一', '二', '三', '四', '五', '六', '日'].map(label => <small key={label} role="columnheader" className={styles.journalWeekday}>{label}</small>)}
      </div>
      {Array.from({ length: weekCount }, (_, week) => <div key={week} className={styles.journalCalendarRow} role="row">
        {Array.from({ length: 7 }, (_, column) => {
          const dayNumber = week * 7 + column - leading + 1
          if (dayNumber < 1 || dayNumber > daysInMonth) return <span key={`empty-${week}-${column}`} role="gridcell" aria-disabled="true" />
          const date = `${month}-${String(dayNumber).padStart(2, '0')}`, group = byDay.get(date), characters = group?.characters ?? 0
          const label = `${date}，${group?.entries.length ?? 0} 篇，${number(characters)} 字`
          return <button key={date} ref={node => {
            if (node) dayButtons.current.set(date, node)
            else dayButtons.current.delete(date)
          }} type="button" role="gridcell" tabIndex={focusedDate === date ? 0 : -1}
            className={styles.journalCalendarDay} data-level={heat(characters)} data-today={date === today || undefined}
            aria-current={date === today ? 'date' : undefined} aria-label={ready ? label : date}
            title={ready ? label : date} aria-pressed={selected === date} disabled={!ready || Boolean(error)}
            onFocus={() => setFocusedDate(date)} onKeyDown={event => handleDayKeyDown(event, date)}
            onClick={() => setSelected(date)}>{dayNumber}</button>
        })}
      </div>)}
    </div>
    <div className={styles.journalLegend} role="group" aria-label="字数颜色图例"><small>正文越长，颜色越深</small>{levels.map((label, i) => <span key={label} title={label} className={styles.journalSwatch} data-level={i} role="img" aria-label={label} />)}</div>
    {ready && selected && <div className={styles.segment}>
      <h3>{selected} · {picked ? `${picked.entries.length} 篇，${number(picked.characters)} 字` : '没有日记'}</h3>
      {picked && <div className={styles.list}>{picked.entries.map((entry, i) => <button key={`${entry.batchId}:${entry.index}`} type="button" onClick={() => openEntry(entry.batchId, entry.index)}>
        <strong>{entry.filename || `当天第 ${i + 1} 篇日记`}</strong><small>{number(entry.characters)} 字 · 查看原文</small>
      </button>)}</div>}
    </div>}
  </section>
}
