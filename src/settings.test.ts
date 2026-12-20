import { describe, expect, it } from '@jest/globals'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

describe('réglages', () => {
  it('valeurs par défaut : qualité haute, son et musique actifs, mode daltonien inactif', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.quality).toBe('high')
    expect(DEFAULT_SETTINGS.colorblind).toBe(false)
    expect(DEFAULT_SETTINGS.textSize).toBe('normal')
  })
  it('anciens réglages (v1 sans qualité ni mode daltonien) : champs manquants complétés', () => {
    expect(parseSettings('{"haptics":false}')).toEqual({ ...DEFAULT_SETTINGS, haptics: false })
  })
  it('mode daltonien et grande taille de texte activés et persistés', () => {
    expect(parseSettings('{"colorblind":true,"textSize":"large"}')).toEqual({
      ...DEFAULT_SETTINGS,
      colorblind: true,
      textSize: 'large',
    })
  })
  it('valeurs invalides ignorées', () => {
    expect(parseSettings('{"quality":"ultra","sound":"oui","music":false,"colorblind":"oui","textSize":"huge"}')).toEqual({
      ...DEFAULT_SETTINGS,
      music: false,
    })
    expect(parseSettings('{{')).toEqual(DEFAULT_SETTINGS)
  })
})
