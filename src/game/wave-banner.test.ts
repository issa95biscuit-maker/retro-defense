import { describe, expect, it } from '@jest/globals'
import { dominantWaveAlien, toastStyle, waveBannerMeta } from './view'

describe('bandeau de vague', () => {
  it('dominantWaveAlien choisit le type le plus nombreux', () => {
    expect(dominantWaveAlien([{ type: 'fast', count: 2 }, { type: 'tank', count: 3 }])).toBe('tank')
    expect(dominantWaveAlien([{ type: 'flyer', count: 1 }, { type: 'fast', count: 1 }])).toBe('flyer')
    expect(dominantWaveAlien([])).toBeNull()
    expect(dominantWaveAlien(undefined)).toBeNull()
  })
  it('waveBannerMeta : badge, pastille, indice et marché', () => {
    const m = waveBannerMeta({ wave: 2, totalWaves: 5, alien: 'fast', label: { symbol: 'JUP', pct: '-3.69 %', down: true } })
    expect(m.badge).toBe('VAGUE 2/5')
    expect(m.alienName).toBe('Rapide')
    expect(m.shape).toBe('●')
    expect(m.colorKey).toBe('fast')
    expect(m.market).toBe('JUP ▼ -3.69 %')
    expect(m.down).toBe(true)
    expect(m.tip.length).toBeGreaterThan(0)
  })
  it('waveBannerMeta boss et données absentes = n/d', () => {
    const m = waveBannerMeta({ wave: 5, totalWaves: 5, alien: null, boss: true, label: null })
    expect(m.badge).toBe('ALERTE BOSS')
    expect(m.alienName).toBe('Boss')
    expect(m.colorKey).toBe('boss')
    expect(m.market).toBe('n/d')
    expect(m.down).toBeNull()
    const u = waveBannerMeta({ wave: 1, totalWaves: 3, alien: null, label: undefined })
    expect(u.alienName).toBe('n/d')
    expect(u.colorKey).toBe('warn')
    expect(u.market).not.toContain('0')
  })
  it('toastStyle : icône + couleur par ton', () => {
    expect(toastStyle('success')).toEqual({ icon: '✔', colorKey: 'up' })
    expect(toastStyle('deny')).toEqual({ icon: '✖', colorKey: 'danger' })
    expect(toastStyle('info').colorKey).toBe('accent')
  })
})
