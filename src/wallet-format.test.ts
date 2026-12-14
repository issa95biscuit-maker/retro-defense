import { expect, test } from '@jest/globals'
import { ellipsify } from './wallet-format'

test('ellipsify', () => {
  expect(ellipsify('6yfNatoCP8zrAhfLh3KxWhdnGpZjC9o3uJzP4FVZheWh')).toBe('6yfN…heWh')
  expect(ellipsify('short')).toBe('short')
  expect(ellipsify(null)).toBe('n/d')
})
