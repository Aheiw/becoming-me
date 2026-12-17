import { expect, it } from 'vitest'
import { bookSections, chapterWeave } from './reading.js'

it('weaves contexts, articles, turning points, topics, dateRange, and experiments into a life book section', () => {
  const events = [
    {
      id: 'e1', title: '更换团队', date: '2025-02-01', topics: ['合作', '边界'], facts: '加入新项目组。', analysis: '',
      evidence: [], updatedAt: '2025-02-02T00:00:00Z',
    },
    {
      id: 'e2', title: '年度复盘', date: '2025-11-10', topics: ['合作'], facts: '确认了退出条款的重要性。', analysis: '',
      evidence: [], updatedAt: '2025-11-11T00:00:00Z',
    },
  ]
  const contexts = [
    { id: 'c1', kind: 'environment' as const, name: '远山团队', role: '新团队', period: '2025', description: '', impact: '', eventIds: ['e1'], links: [{ targetId: 'c2', label: '共事', eventIds: ['e1'] }], updatedAt: '2025-02-02T00:00:00Z' },
    { id: 'c2', kind: 'person' as const, name: '阿禾', role: '搭档', period: '2025', description: '', impact: '', eventIds: [], links: [], updatedAt: '2025-02-02T00:00:00Z' },
  ]
  const articles = [
    { id: 'a1', title: '合作前提', category: 'values', fact: '先对齐节奏。', limits: '仅限长期项目。', eventIds: ['e1'], evidence: [] },
    { id: 'a3', title: '退出机制', category: 'decisions', fact: '需要明确的退出条款。', eventIds: [], evidence: [] },
    { id: 'a2', title: '无关旧条目', category: 'values', fact: '无关。', eventIds: ['other'], evidence: [], deleted: false },
  ]
  const turningPoints = {
    a1: [{ id: 'tp1', date: '2025-03', before: '硬扛', after: '先谈条件', why: '看清边界', eventId: 'e1' }],
    a3: [{ id: 'tp2', date: '2025-11', before: '不好意思提退出', after: '签约前先写清退出方式', why: '复盘后改变', eventId: 'e2' }],
  }
  const experiments = [
    { id: 'exp1', title: '试着提前谈清边界', hypothesis: '提前谈清更安心', action: '下次合作先写备忘', reviewDate: '', status: 'active' as const, outcome: '', reflection: '', articleId: 'a1', createdAt: '2025-03-01', updatedAt: '2025-03-01' },
    { id: 'exp2', title: '无关实验', hypothesis: 'h', action: 'a', reviewDate: '', status: 'active' as const, outcome: '', reflection: '', articleId: 'a2', createdAt: '2025-03-01', updatedAt: '2025-03-01' },
  ]

  const w = chapterWeave(events, contexts, articles, turningPoints, experiments)
  expect(w.dateRange).toEqual({ start: '2025-02-01', end: '2025-11-10' })
  expect(w.topics).toEqual([{ topic: '合作', count: 2 }, { topic: '边界', count: 1 }])
  expect(w.contexts.map(c => c.card.name)).toEqual(['远山团队', '阿禾'])
  expect(w.articles.map(a => a.id)).toEqual(['a1', 'a3'])
  expect(w.turningPoints.map(t => t.id)).toEqual(['tp1', 'tp2'])
  expect(w.experiments.map(e => e.id)).toEqual(['exp1'])
  expect(w.contextsByEvent.get('e1')?.length).toBe(2)
  expect(w.articlesByEvent.get('e1')?.map(a => a.id)).toEqual(['a1'])
  expect(w.articlesByEvent.get('e2')?.map(a => a.id)).toEqual(['a3'])
})

it('marks explicit chapters vs year fallback sections in bookSections', () => {
  const sections = bookSections(
    [
      { id: 'e1', title: '一', date: '2024-01-01', chapterId: 'ch1', facts: 'f', analysis: '', evidence: [], updatedAt: '2024-01-01T00:00:00Z' },
      { id: 'e2', title: '二', date: '2025-05-01', facts: 'f2', analysis: '', evidence: [], updatedAt: '2025-05-01T00:00:00Z' },
    ],
    [{ id: 'ch1', title: '启程', introduction: '序', order: 0 }],
  )
  expect(sections.map(s => ({ id: s.id, isChapter: s.isChapter }))).toEqual([
    { id: 'ch1', isChapter: true },
    { id: 'year-2025', isChapter: false },
  ])
})
