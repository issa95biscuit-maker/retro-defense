import { describe, expect, it } from '@jest/globals'
import { cellAt, cellCenterX, computeGridLayout, laneCenterY } from './layout'

describe('grid layout', () => {
  const l = computeGridLayout(1000, 400, 9, 5, 1)
  it('fits 5 lanes in height and 9+margin cols in width', () => {
    expect(l.cell).toBe(80) // min(1000/10, 400/5)
    expect(l.oy).toBe(0)
    expect(l.ox).toBe(100) // (1000 - 800) / 2
  })
  it('maps a point to a cell', () => {
    expect(cellAt(l, 100, 0)).toEqual({ lane: 0, col: 0 })
    expect(cellAt(l, 100 + 80 * 8 + 79, 399)).toEqual({ lane: 4, col: 8 })
    expect(cellAt(l, 99, 10)).toBeNull()
    expect(cellAt(l, 100 + 80 * 9 + 1, 10)).toBeNull() // spawn margin is not a cell
    expect(cellAt(l, NaN, 10)).toBeNull()
  })
  it('centers', () => {
    expect(cellCenterX(l, 0.5)).toBe(140)
    expect(laneCenterY(l, 2)).toBe(200)
  })
  it('zero size is safe', () => {
    const z = computeGridLayout(0, 0, 9, 5, 1)
    expect(z.cell).toBe(0)
    expect(cellAt(z, 0, 0)).toBeNull()
  })
})
