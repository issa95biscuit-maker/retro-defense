import { expect, test } from '@jest/globals'
import { fmtPct, fmtUsd } from './format'

test('donnée absente → « n/d », jamais 0', () => {
  expect(fmtPct(null)).toBe('n/d')
  expect(fmtUsd(undefined)).toBe('n/d')
  expect(fmtUsd(NaN)).toBe('n/d')
})
test('formats', () => {
  expect(fmtPct(-12.345)).toBe('-12.35 %')
  expect(fmtPct(3)).toBe('+3.00 %')
  expect(fmtUsd(1_234_000_000)).toBe('1.23 Md$')
  expect(fmtUsd(5_500_000)).toBe('5.50 M$')
})
