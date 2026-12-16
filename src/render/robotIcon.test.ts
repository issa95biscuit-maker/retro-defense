import { describe, expect, it } from '@jest/globals'
import { ICON_HALF_EXTENT, ROBOT_ICON_LAYERS, iconScale } from './robotIcon'

describe('robot palette icons', () => {
  it('has a silhouette, an outline and a detail for every robot', () => {
    for (const [type, layers] of Object.entries(ROBOT_ICON_LAYERS)) {
      expect(layers.length).toBe(3)
      expect(layers[0]).toEqual({ shape: type, style: 'fill', opacity: expect.any(Number) })
      expect(layers[1]).toEqual({ shape: type, style: 'stroke', opacity: 1 })
      expect(layers[2].shape.startsWith(type)).toBe(true)
      expect(layers[2].shape).not.toBe(type)
      for (const l of layers) expect(l.opacity).toBeGreaterThan(0)
    }
  })
  it('scales unit shapes to fit the icon box', () => {
    expect(iconScale(26) * ICON_HALF_EXTENT * 2).toBeCloseTo(26)
    expect(iconScale(0)).toBe(0)
    expect(iconScale(-5)).toBe(0)
    expect(iconScale(NaN)).toBe(0)
  })
})
