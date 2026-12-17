import assert from 'node:assert/strict'
import test from 'node:test'
import { assertSafeTestDatabaseTarget } from '../packages/server/src/test/helpers/createTestDb.ts'

test('requires explicit reset permission even for the default test database', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost/becoming_me_test', undefined),
    /BECOMING_ME_ALLOW_TEST_DB_RESET=1/u,
  )
})

test('refuses database names that are not explicitly marked as test databases', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('postgresql://localhost/becoming_me', '1'),
    /not clearly marked/u,
  )
})

test('allows an explicitly authorized PostgreSQL test target', () => {
  assert.doesNotThrow(
    () => assertSafeTestDatabaseTarget('postgresql://localhost/becoming_me_test', '1'),
  )
})

test('rejects malformed URLs without echoing connection credentials', () => {
  assert.throws(
    () => assertSafeTestDatabaseTarget('not-a-url-secret', '1'),
    error => error instanceof Error && error.message.includes('valid PostgreSQL URL') && !error.message.includes('secret'),
  )
})
