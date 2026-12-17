import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { fileURLToPath } from 'url'
import * as schema from '../../db/schema.js'
import type { Db } from '../../types.js'

// src/test/helpers/ → ../../.. → packages/server/drizzle
const DRIZZLE_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url))

export function assertSafeTestDatabaseTarget(connectionString: string, allowReset: string | undefined): void {
  let target: URL
  try {
    target = new URL(connectionString)
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.')
  }

  if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') {
    throw new Error('TEST_DATABASE_URL must use the PostgreSQL protocol.')
  }

  const databaseName = decodeURIComponent(target.pathname.replace(/^\/+/u, ''))
  if (!/(?:^|[_-])test(?:$|[_-])/iu.test(databaseName)) {
    throw new Error('Refusing to reset a database whose name is not clearly marked as a test database.')
  }
  if (allowReset !== '1') {
    throw new Error('Refusing to clear the test database without BECOMING_ME_ALLOW_TEST_DB_RESET=1.')
  }
}

// テスト用PostgreSQL接続（環境変数 TEST_DATABASE_URL または Docker上のデフォルト）
export async function createTestDb(): Promise<{ db: Db; teardown: () => Promise<void> }> {
  const connectionString = process.env.TEST_DATABASE_URL
    ?? 'postgresql://becoming_me:becoming_me@localhost:5432/becoming_me_test'

  assertSafeTestDatabaseTarget(connectionString, process.env.BECOMING_ME_ALLOW_TEST_DB_RESET)

  const client = postgres(connectionString, { max: 1 })
  const db = drizzle(client, { schema })

  // マイグレーション実行
  await migrate(db, { migrationsFolder: DRIZZLE_FOLDER })

  // テスト開始時に全データをクリア（CASCADE で外部キー制約を無視）
  await client.unsafe(`
    TRUNCATE TABLE users CASCADE
  `)

  return {
    db,
    teardown: async () => {
      // DB接続を閉じる
      await client.end()
    },
  }
}

export async function seedUser(db: Db, userId: string, language = 'ja') {
  await db.insert(schema.users).values({ id: userId, name: 'Test User', language })
}

export async function seedSession(db: Db, sessionId: string, userId: string, opts: { type?: 'regular' | 'onboarding' } = {}) {
  await db.insert(schema.sessions).values({
    id: sessionId,
    userId,
    type: opts.type ?? 'regular',
  })
}
