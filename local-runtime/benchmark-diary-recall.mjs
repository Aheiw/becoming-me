// Repeatable synthetic-only benchmark for the local diary recall pipeline.
// Usage: node --import tsx local-runtime/benchmark-diary-recall.mjs
import { performance } from 'node:perf_hooks'
import { interviewDiaryBatches } from '../packages/server/src/db/schema.ts'
import { recallDiary } from '../packages/server/src/personal/diaryRecall.ts'
import { searchMemory } from '../packages/server/src/personal/search.ts'
import { hash } from '../packages/server/src/personal/store.ts'

process.env.BECOMING_ME_EMBEDDINGS = '0'

const SAMPLES = 7
const SIGNAL = new AbortController().signal
const body = '在合成场景里，我对项目选择做了复盘，比较了工作方式、时间安排和合作条件。'.repeat(16)
console.log(JSON.stringify({
  benchmark: 'diary-recall',
  runtime: process.version,
  platform: `${process.platform}-${process.arch}`,
  fixture: 'in-memory synthetic batch rows; embeddings disabled; excludes PostgreSQL I/O',
  entryCharacters: body.length,
  sampleRunsAfterWarmup: SAMPLES,
}))

function percentile(samples, p) {
  return samples[Math.min(samples.length - 1, Math.ceil(samples.length * p) - 1)]
}

function createSyntheticDb(count) {
  const batches = Array.from({ length: count }, (_, i) => ({
    id: `synthetic-batch-${i}`,
    entries: [{
      date: `202${Math.floor(i / 365)}-${String(Math.floor(i / 28) % 12 + 1).padStart(2, '0')}-01`,
      filename: `synthetic-${i}.txt`,
      content: `${body}\n${i % 100 === 0 ? '青绿薄荷计划' : ''}\n合成编号 ${i}`,
    }],
    createdAt: new Date(Date.UTC(2020, 0, 1 + i)),
  }))

  return Object.assign({
    select: () => ({
      from: table => ({
        where: () => table === interviewDiaryBatches
          ? { orderBy: async () => batches }
          : Promise.resolve([]),
      }),
    }),
  }, { syntheticBatches: batches })
}

function topicFor(query) {
  return query.replace(/查(?:阅|找|询)?|读|翻(?:翻|阅)?|检索|搜(?:索)?|看(?:看|一下)?|以前|之前|过去|已保存|已上传|全部|所有|整个|日记(?:库|原文)?|手记|日志|原话|的|了|里/gu, ' ').trim()
}

async function fullChunkReference(db, query) {
  const docs = []
  for (const batch of db.syntheticBatches) for (const [index, entry] of batch.entries.entries()) {
    const key = hash([entry.date, entry.content.trim()])
    for (let start = 0; start < entry.content.length; start += 900) {
      const quote = entry.content.slice(start, start + 1150).trim()
      if (quote) docs.push({
        id: `日记原文-${key}-${start}`, kind: 'diary-text', sourceId: key,
        title: [entry.date, entry.filename].filter(Boolean).join(' · '),
        text: quote, at: batch.createdAt.toISOString(),
        evidence: [{ kind: 'diary', id: batch.id, index, date: entry.date, label: entry.filename, quote }],
      })
    }
  }
  const topic = topicFor(query)
  if (topic) return (await searchMemory(db, 'synthetic-user', docs, topic, SIGNAL, 'diary')).hits.slice(0, 5)
  const sorted = docs.sort((a, b) => (b.evidence[0].date ?? '').localeCompare(a.evidence[0].date ?? ''))
  return [...new Map(sorted.reverse().map(doc => [doc.sourceId, doc])).values()].reverse().slice(0, 5)
}

for (const count of [100, 1_000, 5_000]) {
  const db = createSyntheticDb(count)
  for (const [scenario, query] of [
    ['common-topic', '查日记原文：项目选择'],
    ['rare-topic', '查日记原文：青绿薄荷'],
    ['broad-recent-preview', '查阅所有日记'],
  ]) {
    const measure = async run => {
      const durations = []
      let result
      for (let i = 0; i < SAMPLES + 1; i++) {
        const start = performance.now()
        result = await run()
        const elapsed = performance.now() - start
        if (i > 0) durations.push(elapsed)
      }
      durations.sort((a, b) => a - b)
      return {
        p50Ms: Number(percentile(durations, 0.5).toFixed(2)),
        p95Ms: Number(percentile(durations, 0.95).toFixed(2)),
        heapUsedMB: Number((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)),
        returnedExcerpts: result.length ?? result.hits.length,
      }
    }
    console.log(JSON.stringify({
      scenario,
      syntheticEntries: count,
      samples: SAMPLES,
      current: await measure(() => recallDiary(db, 'synthetic-user', query, { extractEvents: false, signal: SIGNAL })),
      fullChunkReference: await measure(() => fullChunkReference(db, query)),
    }))
  }
}
