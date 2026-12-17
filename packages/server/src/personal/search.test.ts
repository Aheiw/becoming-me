import { afterEach, expect, it, vi } from 'vitest'
import type { Db } from '../types.js'
import { keywordCandidateMatcher, keywordMatcher, searchMemory, type MemoryDoc } from './search.js'

afterEach(() => vi.unstubAllEnvs())

it('fast candidate filter never drops a result accepted by exact keyword scoring', () => {
  const cases = [
    ['青绿薄荷项目', ['青绿薄荷项目计划', '普通日记，提到青绿薄荷', '青绿、薄荷的项目记录', '没有对应内容']],
    ['project planning', ['project planning notes', 'A project was planned', 'projector setup', 'unrelated diary']],
    ['搬家环境变化', ['搬家后环境出现变化', '记录搬家和新环境', '环境稳定没有变化', '无关内容']],
  ] as const

  for (const [query, texts] of cases) {
    const exact = keywordMatcher(query)
    const candidate = keywordCandidateMatcher(query, 0.12)
    for (const text of texts) {
      if (exact(text) >= 0.12) expect(candidate(text), `${query} should retain: ${text}`).toBe(true)
    }
  }
})

it('candidate filter allows safe false positives but requires enough query-token matches', () => {
  expect(keywordCandidateMatcher('project planning', 0.5)('projector setup')).toBe(true)
  expect(keywordCandidateMatcher('青绿薄荷', 0.5)('青绿项目')).toBe(false)
})

it('keeps the highest-ranked excerpt per source while retaining stable ties', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '0')
  const makeDoc = (id: string, sourceId: string, quote: string): MemoryDoc => ({
    id, kind: 'diary-text', sourceId, title: '合成日记', text: quote, at: '2025-01-01T00:00:00.000Z',
    evidence: [{ kind: 'diary', id: 'synthetic-batch', quote, date: '2025-01-01' }],
  })
  const result = await searchMemory({} as Db, 'synthetic-user', [
    makeDoc('first-weak', 'source-a', '青绿普通记录'),
    makeDoc('source-b', 'source-b', '青绿薄荷相关'),
    makeDoc('first-strong', 'source-a', '青绿薄荷完整记录'),
  ], '青绿薄荷', undefined, 'diary')

  expect(result.hits.map(hit => hit.sourceId)).toEqual(['source-b', 'source-a'])
  expect(result.hits[1].id).toBe('first-strong')
})
