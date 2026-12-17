// Synthetic JSONB-backed database benchmark. Uses only an in-memory PGlite database.
// Usage: node --import tsx local-runtime/benchmark-diary-recall-pglite.mjs
import { performance } from 'node:perf_hooks'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { desc, eq } from 'drizzle-orm'
import * as schema from '../packages/server/src/db/schema.ts'
import { recallDiary } from '../packages/server/src/personal/diaryRecall.ts'
import { hash } from '../packages/server/src/personal/store.ts'
import { searchMemory } from '../packages/server/src/personal/search.ts'

process.env.BECOMING_ME_EMBEDDINGS = '0'
const SAMPLES = 7
const SIGNAL = new AbortController().signal
const body = '在合成场景里，我对项目选择做了复盘，比较了工作方式、时间安排和合作条件。'.repeat(16)
const workloads = [
  { count: 100, userId: 'synthetic-100' },
  { count: 1_000, userId: 'synthetic-1000' },
  { count: 5_000, userId: 'synthetic-5000' },
]
const queries = [
  ['common-topic', '查日记原文：项目选择'],
  ['rare-topic', '查日记原文：青绿薄荷'],
  ['broad-recent-preview', '查阅所有日记'],
]

function percentile(samples, p) {
  return samples[Math.min(samples.length - 1, Math.ceil(samples.length * p) - 1)]
}

function topicFor(query) {
  return query.replace(/查(?:阅|找|询)?|读|翻(?:翻|阅)?|检索|搜(?:索)?|看(?:看|一下)?|以前|之前|过去|已保存|已上传|全部|所有|整个|日记(?:库|原文)?|手记|日志|原话|的|了|里/gu, ' ').trim()
}

async function fullChunkReference(db, userId, query) {
  const rows = await db.select({
    id: schema.interviewDiaryBatches.id,
    entries: schema.interviewDiaryBatches.entries,
    createdAt: schema.interviewDiaryBatches.createdAt,
  }).from(schema.interviewDiaryBatches)
    .where(eq(schema.interviewDiaryBatches.userId, userId))
    .orderBy(desc(schema.interviewDiaryBatches.createdAt))
  const docs = []
  for (const batch of rows) for (const [index, entry] of batch.entries.entries()) {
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
  if (topic) return (await searchMemory(db, userId, docs, topic, SIGNAL, 'diary')).hits.slice(0, 5)
  const sorted = docs.sort((a, b) => (b.evidence[0].date ?? '').localeCompare(a.evidence[0].date ?? ''))
  return [...new Map(sorted.reverse().map(doc => [doc.sourceId, doc])).values()].reverse().slice(0, 5)
}

async function measure(run) {
  const durations = []
  let result
  for (let i = 0; i < SAMPLES + 1; i++) {
    const start = performance.now()
    result = await run()
    if (i > 0) durations.push(performance.now() - start)
  }
  durations.sort((a, b) => a - b)
  return {
    p50Ms: Number(percentile(durations, 0.5).toFixed(2)),
    p95Ms: Number(percentile(durations, 0.95).toFixed(2)),
    resultCount: result.length ?? result.hits.length,
  }
}

const pg = await PGlite.create()
const socket = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 0 })
let client
try {
  await socket.start()
  client = postgres(`postgres://benchmark@${socket.getServerConn()}/postgres?sslmode=disable`, { max: 1 })
  const db = drizzle(client, { schema })
  await client.unsafe(`
    CREATE TABLE users (id text PRIMARY KEY);
    CREATE TABLE interview_diary_batches (
      id text PRIMARY KEY, user_id text NOT NULL, entries jsonb NOT NULL,
      analysis jsonb, origin text NOT NULL DEFAULT 'import', created_at timestamptz NOT NULL
    );
    CREATE TABLE diary_entries (
      id text PRIMARY KEY, user_id text NOT NULL, entry_date text, filename text,
      content text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    );
  `)
  const createdAt = new Date('2025-01-01T00:00:00.000Z')
  for (const workload of workloads) {
    await client.unsafe('INSERT INTO users (id) VALUES ($1)', [workload.userId])
    const entries = Array.from({ length: workload.count }, (_, i) => ({
      date: new Date(Date.UTC(2010, 0, i + 1)).toISOString().slice(0, 10),
      filename: `synthetic-${i + 1}.txt`,
      content: `${body}\n${i % 100 === 0 ? '青绿薄荷计划' : ''}\n合成编号 ${i + 1}`,
    }))
    const batches = []
    for (let i = 0; i < entries.length; i += 250) {
      batches.push({
        id: `${workload.userId}-batch-${i / 250}`,
        userId: workload.userId,
        entries: entries.slice(i, i + 250),
        createdAt,
      })
    }
    await db.insert(schema.interviewDiaryBatches).values(batches)
  }

  console.log(JSON.stringify({
    benchmark: 'diary-recall-pglite',
    runtime: process.version,
    platform: `${process.platform}-${process.arch}`,
    database: 'PGlite in-memory PostgreSQL; synthetic JSONB batches; embeddings disabled; excludes disk/network I/O',
    entryCharacters: body.length,
    batchSize: 250,
    samplesAfterWarmup: SAMPLES,
  }))
  for (const workload of workloads) for (const [scenario, query] of queries) {
    const current = await measure(() => recallDiary(db, workload.userId, query, { extractEvents: false, signal: SIGNAL }))
    const fullChunks = await measure(() => fullChunkReference(db, workload.userId, query))
    console.log(JSON.stringify({
      scenario,
      syntheticEntries: workload.count,
      current,
      fullChunkReference: fullChunks,
    }))
  }
} finally {
  if (client) await client.end()
  await socket.stop()
  await pg.close()
}
