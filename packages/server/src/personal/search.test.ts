import { expect, it } from 'vitest'
import { keywordCandidateMatcher, keywordMatcher } from './search.js'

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
