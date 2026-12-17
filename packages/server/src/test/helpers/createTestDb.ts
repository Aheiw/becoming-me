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

  const client = postgres(connectionString, {
    ...target,
    max: 1,
    connection: { search_path: 'public' },
  })
  const db = drizzle(client, { schema })

  try {
    // Keep unqualified migration and test queries inside public, including after reconnects.
    await client.unsafe('SET search_path TO public')

    // Drizzle stores its migration ledger in the dedicated "drizzle" schema by default.
    await migrate(db, { migrationsFolder: DRIZZLE_FOLDER, migrationsSchema: 'drizzle' })

    // TRUNCATE ... CASCADE follows foreign keys (and partitions), including across schemas.
    // Refuse the destructive reset if that dependency closure escapes public.
    const externalDependencies = await client.unsafe(`
      WITH RECURSIVE cascade_edges(parent_oid, child_oid) AS (
        SELECT confrelid, conrelid
        FROM pg_constraint
        WHERE contype = 'f'
        UNION ALL
        SELECT inhparent, inhrelid
        FROM pg_inherits
      ),
      affected_relations(oid) AS (
        SELECT 'public.users'::regclass::oid
        UNION
        SELECT edges.child_oid
        FROM affected_relations AS affected
        JOIN cascade_edges AS edges ON edges.parent_oid = affected.oid
      )
      SELECT DISTINCT namespaces.nspname AS schema_name
      FROM affected_relations
      JOIN pg_class AS relations ON relations.oid = affected_relations.oid
      JOIN pg_namespace AS namespaces ON namespaces.oid = relations.relnamespace
      WHERE namespaces.nspname <> 'public'
    `)
    if (externalDependencies.length > 0) {
      throw new Error('Refusing to reset public.users because CASCADE would reach a table outside public.')
    }

    await client.unsafe('TRUNCATE TABLE public.users CASCADE')
  } catch (error) {
    await client.end({ timeout: 0 }).catch(() => {})
    throw error
  }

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
