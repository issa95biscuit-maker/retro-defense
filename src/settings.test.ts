import { describe, expect, it } from '@jest/globals'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

describe('réglages', () => {
  it('valeurs par défaut : qualité haute, son et musique actifs', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.quality).toBe('high')
  })
  it('anciens réglages (v1 sans qualité) : champs manquants complétés', () => {
    expect(parseSettings('{"haptics":false}')).toEqual({ ...DEFAULT_SETTINGS, haptics: false })
  })
  it('valeurs invalides ignorées', () => {
    expect(parseSettings('{"quality":"ultra","sound":"oui","music":false}')).toEqual({
      ...DEFAULT_SETTINGS,
      music: false,
    })
    expect(parseSettings('{{')).toEqual(DEFAULT_SETTINGS)
  })
})
