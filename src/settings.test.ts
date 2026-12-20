import { describe, expect, it } from '@jest/globals'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

describe('réglages', () => {
  it('valeurs par défaut : qualité haute, son et musique actifs, mode daltonien inactif', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.quality).toBe('high')
    expect(DEFAULT_SETTINGS.colorblind).toBe(false)
  })
  it('anciens réglages (v1 sans qualité ni mode daltonien) : champs manquants complétés', () => {
    expect(parseSettings('{"haptics":false}')).toEqual({ ...DEFAULT_SETTINGS, haptics: false })
  })
  it('mode daltonien activé et persisté', () => {
    expect(parseSettings('{"colorblind":true}')).toEqual({ ...DEFAULT_SETTINGS, colorblind: true })
  })
  it('valeurs invalides ignorées', () => {
    expect(parseSettings('{"quality":"ultra","sound":"oui","music":false,"colorblind":"oui"}')).toEqual({
      ...DEFAULT_SETTINGS,
      music: false,
    })
    expect(parseSettings('{{')).toEqual(DEFAULT_SETTINGS)
  })
})
