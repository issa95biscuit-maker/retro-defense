import { describe, expect, it } from '@jest/globals'
import { DEFAULT_SETTINGS, isDefaultSettings, parseSettings, settingsSummaryPills } from './settings'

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
  it('isDefaultSettings détecte tout écart aux réglages par défaut', () => {
    expect(isDefaultSettings(DEFAULT_SETTINGS)).toBe(true)
    expect(isDefaultSettings({ ...DEFAULT_SETTINGS, quality: 'low' })).toBe(false)
    expect(isDefaultSettings({ ...DEFAULT_SETTINGS, colorblind: true })).toBe(false)
  })
  it('settingsSummaryPills résume audio, qualité et options d’accessibilité actives', () => {
    expect(settingsSummaryPills(DEFAULT_SETTINGS)).toEqual([
      { id: 'audio', label: '♪ AUDIO ON', tone: 'up' },
      { id: 'quality', label: '◆ HD', tone: 'up' },
    ])
    expect(
      settingsSummaryPills({
        ...DEFAULT_SETTINGS,
        sound: false,
        music: false,
        quality: 'low',
        colorblind: true,
        textSize: 'large',
      }),
    ).toEqual([
      { id: 'audio', label: '♪ MUET', tone: 'dim' },
      { id: 'quality', label: '◇ ÉCO', tone: 'warn' },
      { id: 'colorblind', label: '◐ DALTONIEN', tone: 'up' },
      { id: 'textSize', label: 'Aa+ GRANDE', tone: 'gold' },
    ])
    expect(settingsSummaryPills({ ...DEFAULT_SETTINGS, music: false })[0].label).toBe('♪ EFFETS')
    expect(settingsSummaryPills({ ...DEFAULT_SETTINGS, sound: false })[0].label).toBe('♫ MUSIQUE')
  })
})
