import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarDateForKey } from '../packages/web/src/components/personal/calendarNavigation.ts'

test('moves by day and week across month and year boundaries', () => {
  assert.equal(calendarDateForKey('2026-12-01', 'ArrowLeft'), '2026-11-30')
  assert.equal(calendarDateForKey('2026-12-31', 'ArrowDown'), '2027-01-07')
  assert.equal(calendarDateForKey('2027-01-01', 'ArrowUp'), '2026-12-25')
})

test('Home and End target Monday and Sunday of the same week', () => {
  assert.equal(calendarDateForKey('2026-12-17', 'Home'), '2026-12-14')
  assert.equal(calendarDateForKey('2026-12-17', 'End'), '2026-12-20')
})

test('PageUp and PageDown preserve day when possible and clamp month ends', () => {
  assert.equal(calendarDateForKey('2026-03-31', 'PageUp'), '2026-02-28')
  assert.equal(calendarDateForKey('2024-01-31', 'PageDown'), '2024-02-29')
  assert.equal(calendarDateForKey('2026-12-17', 'PageDown'), '2027-01-17')
})

test('ignores keys that are not calendar navigation commands', () => {
  assert.equal(calendarDateForKey('2026-12-17', 'Enter'), null)
})
