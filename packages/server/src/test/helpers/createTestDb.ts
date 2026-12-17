import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { fileURLToPath } from 'url'
import * as schema from '../../db/schema.js'
import type { Db } from '../../types.js'

// src/test/helpers/ → ../../.. → packages/server/drizzle
const DRIZZLE_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url))

export function assertSafeTestDatabaseTarget(
  connectionString: string,
  authorizedTarget: string | undefined,
): { hostname: string; port: number; database: 'becoming_me_test' } {
  let target: URL
  try {
    target = new URL(connectionString)
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.')
  }

  if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') {
    throw new Error('TEST_DATABASE_URL must use the PostgreSQL protocol.')
  }

  if (target.search || target.hash) {
    throw new Error('TEST_DATABASE_URL must not contain query parameters or fragments.')
  }

  const hostname = target.hostname.toLowerCase()
  if (!['localhost', '127.0.0.1'].includes(hostname)) {
    throw new Error('Destructive feature tests are restricted to a local PostgreSQL server.')
  }

  if (target.pathname !== '/becoming_me_test') {
    throw new Error('Destructive feature tests require the exact disposable database name "becoming_me_test".')
  }

  if (!target.port) {
    throw new Error('TEST_DATABASE_URL must specify the PostgreSQL port explicitly.')
  }

  const port = Number(target.port)
  const fingerprint = `${hostname}:${port}/becoming_me_test`
  if (authorizedTarget !== fingerprint) {
    throw new Error(`Refusing to clear the test database without BECOMING_ME_TEST_DB_RESET_TARGET=${fingerprint}.`)
  }
  return { hostname, port, database: 'becoming_me_test' }
}

// Disposable local test DB only; the target is validated before any connection or migration.
export async function createTestDb(): Promise<{ db: Db; teardown: () => Promise<void> }> {
  const connectionString = process.env.TEST_DATABASE_URL
    ?? 'postgresql://becoming_me:becoming_me@localhost:5432/becoming_me_test'

  const target = assertSafeTestDatabaseTarget(connectionString, process.env.BECOMING_ME_TEST_DB_RESET_TARGET)

  const client = postgres(connectionString, { ...target, max: 1 })
  const db = drizzle(client, { schema })

  // Keep unqualified migration and test queries inside the disposable public schema.
  await client.unsafe('SET search_path TO public')

  // マイグレーション実行
  await migrate(db, { migrationsFolder: DRIZZLE_FOLDER })

  // テスト開始時に全データをクリア（CASCADE で外部キー制約を無視）
  await client.unsafe('TRUNCATE TABLE public.users CASCADE')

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
