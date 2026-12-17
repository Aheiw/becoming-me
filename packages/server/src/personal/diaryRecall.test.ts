import { PgDialect } from 'drizzle-orm/pg-core'
import { afterEach, expect, it, vi } from 'vitest'
import { interviewDiaryBatches, personalVectors } from '../db/schema.js'
import type { Db } from '../types.js'
import { normalizeDiaryQuery, recallDiary } from './diaryRecall.js'
import { EMBEDDING_MODEL, searchable, searchMemory } from './search.js'
import { hash } from './store.js'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('keeps names and short Chinese topics intact while removing only the diary-search framing', () => {
  expect(normalizeDiaryQuery('查日记原文：王和平').topic).toBe('王和平')
  expect(normalizeDiaryQuery('查日记原文：和平').topic).toBe('和平')
  expect(normalizeDiaryQuery('查日记原文：中信').topic).toBe('中信')
})

it('extracts Chinese and numeric date scopes without leaving date particles as search terms', () => {
  expect(normalizeDiaryQuery('查阅2024年4月15日的日记')).toEqual({ topic: '', dates: ['2024-04-15'] })
  expect(normalizeDiaryQuery('查2024/4/15日记')).toEqual({ topic: '', dates: ['2024-04-15'] })
  expect(normalizeDiaryQuery('查2024年4月的日记')).toEqual({ topic: '', dates: ['2024-04'] })
})

it('treats broad archive requests as unscoped previews rather than topic searches', () => {
  expect(normalizeDiaryQuery('查阅所有日记')).toEqual({ topic: '', dates: [] })
  expect(normalizeDiaryQuery('看一下全部的日记原文')).toEqual({ topic: '', dates: [] })
})

it('removes extraction instructions only for event-extraction queries', () => {
  expect(normalizeDiaryQuery('请从日记里提取所有重要事件', true)).toEqual({ topic: '', dates: [] })
  expect(normalizeDiaryQuery('查日记原文：重要事件').topic).toBe('重要事件')
})

it('pushes a selected diary batch filter into the database query', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '0')
  const rows = [{
    id: 'synthetic-focus-batch',
    entries: [{ date: '2024-04-15', filename: 'synthetic.txt', content: '我选择了一个虚构的项目。' }],
    createdAt: new Date('2024-04-16T00:00:00.000Z'),
  }]
  let queriedTable: unknown
  let whereClause: unknown
  const db = {
    select: () => ({
      from: (table: unknown) => {
        queriedTable = table
        return {
          where: (clause: unknown) => {
            whereClause = clause
            return { orderBy: async () => rows }
          },
        }
      },
    }),
  } as unknown as Db

  const result = await recallDiary(db, 'synthetic-user', '日记里这个项目', {
    batchId: 'synthetic-focus-batch',
    extractEvents: false,
    signal: new AbortController().signal,
  })

  const query = new PgDialect().sqlToQuery(whereClause as Parameters<PgDialect['sqlToQuery']>[0])
  expect(queriedTable).toBe(interviewDiaryBatches)
  expect(query.sql).toContain('"interview_diary_batches"."user_id"')
  expect(query.sql).toContain('"interview_diary_batches"."id"')
  expect(query.params).toContain('synthetic-user')
  expect(query.params).toContain('synthetic-focus-batch')
  expect(result.available).toBe(1)
})

it('only materializes topical candidates with lexical evidence when no vector is cached', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '0')
  const createdAt = new Date('2025-02-01T00:00:00.000Z')
  const entries = [
    { date: '2025-01-01', filename: 'a.txt', content: '普通的虚构日记内容。' },
    { date: '2025-01-02', filename: 'b.txt', content: '我认真记录了青绿薄荷计划的决定。' },
    { date: '2025-01-03', filename: 'c.txt', content: '另一篇没有相关主题的虚构记录。' },
  ]
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => table === interviewDiaryBatches
          ? { orderBy: async () => [{ id: 'synthetic-batch', entries, createdAt }] }
          : Promise.resolve([]),
      }),
    }),
  } as unknown as Db

  const result = await recallDiary(db, 'synthetic-user', '查日记原文：青绿薄荷', {
    extractEvents: false,
    signal: new AbortController().signal,
  })

  expect(result.scanned).toBe(3)
  expect(result.hits).toHaveLength(1)
  expect(result.hits[0].evidence[0].quote).toContain('青绿薄荷')
})

it('builds only the five most recent source excerpts for broad preview requests', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '0')
  const entries = Array.from({ length: 10 }, (_, i) => ({
    date: `2025-01-${String(i + 1).padStart(2, '0')}`,
    filename: `synthetic-${i + 1}.txt`,
    content: `合成日记正文编号 ${i + 1}`,
  }))
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => table === interviewDiaryBatches
          ? { orderBy: async () => [{ id: 'synthetic-batch', entries, createdAt: new Date() }] }
          : Promise.resolve([]),
      }),
    }),
  } as unknown as Db

  const result = await recallDiary(db, 'synthetic-user', '查阅所有日记', {
    extractEvents: false,
    signal: new AbortController().signal,
  })

  expect(result.available).toBe(10)
  expect(result.hits.map(hit => hit.evidence[0].date)).toEqual([
    '2025-01-10', '2025-01-09', '2025-01-08', '2025-01-07', '2025-01-06',
  ])
})

it('keeps semantic-only diary candidates from the existing local vector index', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '1')
  const content = '这篇合成日记记录了一个普通的周末安排。'
  const date = '2025-01-02'
  const filename = 'synthetic.txt'
  const batchId = 'synthetic-batch'
  const createdAt = new Date('2025-01-03T00:00:00.000Z')
  const key = hash([date, content.trim()])
  const quote = content.trim().slice(0, 1150)
  const doc = {
    id: `日记原文-${key}-0`,
    kind: 'diary-text' as const,
    sourceId: key,
    title: `${date} · ${filename}`,
    text: quote,
    at: createdAt.toISOString(),
    evidence: [{ kind: 'diary' as const, id: batchId, index: 0, date, label: filename, quote }],
  }
  const vector = Array.from({ length: 1024 }, (_, i) => i === 0 ? 1 : 0)
  const cached = {
    userId: 'synthetic-user',
    documentId: doc.id,
    signature: hash([EMBEDDING_MODEL, searchable(doc)]),
    embedding: vector,
  }
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => table === interviewDiaryBatches
          ? { orderBy: async () => [{ id: batchId, entries: [{ date, filename, content }], createdAt }] }
          : Promise.resolve(table === personalVectors ? [cached] : []),
      }),
    }),
  } as unknown as Db
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ embeddings: [vector] }), {
    headers: { 'Content-Type': 'application/json' },
  })))

  const result = await recallDiary(db, 'synthetic-user', '查日记原文：青绿薄荷', {
    extractEvents: false,
    signal: new AbortController().signal,
  })

  expect(result.hits).toHaveLength(1)
  expect(result.hits[0].evidence[0].quote).toBe(content)
})

it('does not lexically prune semantic-only candidates before first embedding index', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '1')
  const content = '这篇合成日记只写了一个没有关键词的普通描述。'
  const createdAt = new Date('2025-01-03T00:00:00.000Z')
  const vector = Array.from({ length: 1024 }, (_, i) => i === 0 ? 1 : 0)
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => table === interviewDiaryBatches
          ? { orderBy: async () => [{ id: 'synthetic-batch', entries: [{ date: '2025-01-02', filename: 'synthetic.txt', content }], createdAt }] }
          : Promise.resolve([]),
      }),
    }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: async () => undefined }) }),
  } as unknown as Db
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ embeddings: [vector, vector] }), {
    headers: { 'Content-Type': 'application/json' },
  })))

  const result = await recallDiary(db, 'synthetic-user', '查日记原文：青绿薄荷', {
    extractEvents: false,
    signal: new AbortController().signal,
  })

  expect(result.hits).toHaveLength(1)
  expect(result.hits[0].evidence[0].quote).toBe(content)
})

it('reports cold semantic-index coverage and reaches later chunks on a subsequent search', async () => {
  vi.stubEnv('BECOMING_ME_EMBEDDINGS', '1')
  const targetVector = Array.from({ length: 1024 }, (_, i) => i === 0 ? 1 : 0)
  const otherVector = Array.from({ length: 1024 }, (_, i) => i === 1 ? 1 : 0)
  const vectors = new Map<string, { userId: string; documentId: string; signature: string; embedding: number[] }>()
  vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
    const { input } = JSON.parse(String(init?.body)) as { input: string[] }
    const embeddings = input.map((text, index) => index === 0 || text.includes('独特目标') ? targetVector : otherVector)
    return new Response(JSON.stringify({ embeddings }), { headers: { 'Content-Type': 'application/json' } })
  }))
  const db = {
    select: () => ({
      from: () => ({ where: async () => [...vectors.values()] }),
    }),
    insert: () => ({
      values: (row: { userId: string; documentId: string; signature: string; embedding: number[] }) => ({
        onConflictDoUpdate: async () => { vectors.set(row.documentId, row) },
      }),
    }),
  } as unknown as Db
  const docs = Array.from({ length: 10 }, (_, index) => {
    const quote = `合成日记正文编号 ${index + 1}${index === 9 ? ' 独特目标' : ''}`
    return {
      id: `日记原文-synthetic-${index}-0`,
      kind: 'diary-text' as const,
      sourceId: `synthetic-${index}`,
      title: '合成日记',
      text: quote,
      at: '2025-01-01T00:00:00.000Z',
      evidence: [{ kind: 'diary' as const, id: 'synthetic-batch', index, date: '2025-01-01', quote }],
    }
  })

  const first = await searchMemory(db, 'synthetic-user', docs, '青绿薄荷', undefined, 'diary')
  expect(first.semanticCoverage).toEqual({ indexed: 8, total: 10, complete: false })
  expect(first.hits).toHaveLength(0)

  const second = await searchMemory(db, 'synthetic-user', docs, '青绿薄荷', undefined, 'diary')
  expect(second.semanticCoverage).toEqual({ indexed: 10, total: 10, complete: true })
  expect(second.hits.map(hit => hit.sourceId)).toContain('synthetic-9')
})
