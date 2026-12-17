import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { assertSafeTestDatabaseTarget } from '../packages/server/src/test/helpers/createTestDb.ts'

const serverRequire = createRequire(new URL('../packages/server/package.json', import.meta.url))
const postgres = serverRequire('postgres')

test('requires explicit target-bound reset permission even for the default test database', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5432/becoming_me_test', undefined),
    /BECOMING_ME_TEST_DB_RESET_TARGET=localhost:5432\/becoming_me_test/u,
  )
})

test('refuses database names other than the disposable test database', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5432/production_test', 'localhost:5432/production_test'),
    /exact disposable database name/u,
  )
})

test('refuses duplicate slashes and percent-encoded database paths', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5432//becoming_me_test', 'localhost:5432/becoming_me_test'),
    /exact disposable database name/u,
  )
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5432/becoming%5Fme_test', 'localhost:5432/becoming_me_test'),
    /exact disposable database name/u,
  )
})

test('requires an explicit port so PGPORT cannot redirect the connection', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost/becoming_me_test', 'localhost:5432/becoming_me_test'),
    /specify the PostgreSQL port explicitly/u,
  )
})

test('refuses remote PostgreSQL targets even with a matching authorization value', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://db.prod.example/becoming_me_test', 'db.prod.example:5432/becoming_me_test'),
    /restricted to a local PostgreSQL/u,
  )
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://[::1]:5432/becoming_me_test', '[::1]:5432/becoming_me_test'),
    /restricted to a local PostgreSQL/u,
  )
})

test('refuses URLs whose query parameters could override the connection target', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost/becoming_me_test?host=db.prod.example', 'localhost:5432/becoming_me_test'),
    /must not contain query parameters/u,
  )
})

test('allows the exact local PostgreSQL test target only when its fingerprint is authorized', () => {
  assert.doesNotThrow(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5432/becoming_me_test', 'localhost:5432/becoming_me_test'),
  )
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost:5433/becoming_me_test', 'localhost:5432/becoming_me_test'),
    /Refusing to clear/u,
  )
  assert.deepEqual(
    assertSafeTestDatabaseTarget('postgresql://localhost:5432/becoming_me_test', 'localhost:5432/becoming_me_test'),
    { hostname: 'localhost', port: 5432, database: 'becoming_me_test' },
  )
  assert.deepEqual(
    assertSafeTestDatabaseTarget('postgresql://127.0.0.1:5432/becoming_me_test', '127.0.0.1:5432/becoming_me_test'),
    { hostname: '127.0.0.1', port: 5432, database: 'becoming_me_test' },
  )
})

test('passes a validated target to postgres.js so PG* variables cannot redirect it', async () => {
  const envNames = ['PGHOST', 'PGPORT', 'PGDATABASE']
  const previousEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]))
  process.env.PGHOST = '203.0.113.8'
  process.env.PGPORT = '6543'
  process.env.PGDATABASE = 'production'

  const connectionString = 'postgresql://localhost:5432/becoming_me_test'
  const target = assertSafeTestDatabaseTarget(connectionString, 'localhost:5432/becoming_me_test')
  const client = postgres(connectionString, {
    ...target,
    max: 1,
    connection: { search_path: 'public' },
  })

  try {
    assert.deepEqual(client.options.host, ['localhost'])
    assert.deepEqual(client.options.port, [5432])
    assert.equal(client.options.database, 'becoming_me_test')
    assert.equal(client.options.connection.search_path, 'public')
  } finally {
    await client.end({ timeout: 0 })
    for (const name of envNames) {
      if (previousEnv[name] === undefined) delete process.env[name]
      else process.env[name] = previousEnv[name]
    }
  }
})

test('rejects malformed URLs without echoing connection credentials', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('not-a-url-secret', '1'),
    error => error instanceof Error && error.message.includes('valid PostgreSQL URL') && !error.message.includes('secret'),
  )
})
