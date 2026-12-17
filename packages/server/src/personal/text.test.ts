import { expect, it } from 'vitest'
import { safeTextSlice } from './text.js'

it('expands either edge when an offset would split a supplementary character', () => {
  const text = 'a🙂b'
  expect(safeTextSlice(text, 0, 2)).toBe('a🙂')
  expect(safeTextSlice(text, 2, 4)).toBe('🙂b')
})

it('leaves ordinary slices and out-of-range offsets safe', () => {
  expect(safeTextSlice('成我档案', 1, 3)).toBe('我档')
  expect(safeTextSlice('abc', -10, 2)).toBe('ab')
  expect(safeTextSlice('abc', 2, 100)).toBe('c')
})
