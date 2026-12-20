import { describe, expect, it } from '@jest/globals'
import { colorblindOverrides, colors, scaledFont, sizes, textScale, themeColor, type ColorKey } from './theme'

describe('palette et mode daltonien', () => {
  it('retourne les couleurs par défaut quand le mode daltonien est inactif', () => {
    const keys: ColorKey[] = ['up', 'down', 'fast', 'tank', 'flyer', 'boss', 'ghost', 'ghostBad', 'text']
    for (const k of keys) {
      expect(themeColor(k, false)).toBe(colors[k])
    }
  })

  it('distingue les 4 types d’aliens et les paires hausse/baisse en mode daltonien', () => {
    const aliens = new Set([
      themeColor('fast', true),
      themeColor('tank', true),
      themeColor('flyer', true),
      themeColor('boss', true),
    ])
    expect(aliens.size).toBe(4)
    expect(themeColor('up', true)).not.toBe(themeColor('down', true))
    expect(themeColor('ghost', true)).not.toBe(themeColor('ghostBad', true))
    expect(themeColor('hpRobot', true)).not.toBe(themeColor('hpAlien', true))
    // Les clés sans surcharge gardent leur couleur d'origine
    expect(themeColor('bg', true)).toBe(colors.bg)
  })

  it('chaque surcharge daltonienne est un code hexadécimal valide', () => {
    for (const hex of Object.values(colorblindOverrides)) {
      expect(hex).toMatch(/^#[0-9A-F]{6}$/i)
    }
  })
})

describe('taille de police réglable', () => {
  it('conserve la taille exacte en mode normal', () => {
    for (const v of Object.values(sizes.font)) {
      expect(scaledFont(v, 'normal')).toBe(v)
    }
  })

  it('agrandit nettement les polices en mode grande taille (+20 %)', () => {
    expect(textScale.large).toBeGreaterThan(textScale.normal)
    for (const v of Object.values(sizes.font)) {
      expect(scaledFont(v, 'large')).toBeGreaterThan(v)
      expect(Number.isInteger(scaledFont(v, 'large'))).toBe(true)
    }
    expect(scaledFont(15, 'large')).toBe(18)
  })
})
