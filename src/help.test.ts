import { describe, expect, it } from '@jest/globals'
import { GAME_CONFIG } from './game/config'
import {
  HELP_ALIENS,
  HELP_CARDS,
  HELP_CONTROLS,
  HELP_ROBOTS,
  helpSummaryPills,
  helpToneColor,
  shouldAutoShowHelp,
} from './help'
import { colors, themeColor } from './theme'

describe('aide « Comment jouer »', () => {
  it('ouverture automatique une seule fois', () => {
    expect(shouldAutoShowHelp(null)).toBe(true)
    expect(shouldAutoShowHelp('')).toBe(true)
    expect(shouldAutoShowHelp('1')).toBe(false)
  })
  it('4 cartes courtes : poser, énergie, recycler / base, Cockpit', () => {
    expect(HELP_CARDS).toHaveLength(4)
    expect(HELP_CARDS.map((c) => c.step)).toEqual(['01', '02', '03', '04'])
    for (const c of HELP_CARDS) {
      expect(c.title.length).toBeGreaterThan(0)
      expect(c.icon.length).toBeGreaterThan(0)
      expect(c.body.length).toBeLessThanOrEqual(160)
    }
    const all = HELP_CARDS.map((c) => c.body).join(' ')
    expect(all).toMatch(/Générateur/)
    expect(all).toMatch(/Appui long/)
    expect(all).toMatch(/base/)
    expect(all).toMatch(/Cockpit/)
    expect(all).toMatch(/15 s/)
    expect(all).not.toMatch(/plante|zombie|tournesol|soleil/i)
  })
  it('fiches robots alignées sur GAME_CONFIG (coût, PV, délai, recyclage)', () => {
    expect(HELP_ROBOTS).toHaveLength(3)
    const byType = Object.fromEntries(HELP_ROBOTS.map((r) => [r.type, r]))
    for (const type of ['generator', 'laser', 'shield'] as const) {
      expect(byType[type].cost).toBe(GAME_CONFIG.robots[type].cost)
      expect(byType[type].hp).toBe(GAME_CONFIG.robots[type].hp)
      expect(byType[type].cooldownSec).toBe(GAME_CONFIG.robots[type].cooldownSec)
      expect(byType[type].refund).toBe(Math.floor(GAME_CONFIG.robots[type].cost * GAME_CONFIG.recycleRefundRatio))
    }
    expect(byType.generator.role).toContain(String(GAME_CONFIG.robots.generator.energyAmount))
    expect(byType.shield.role).toContain(String(GAME_CONFIG.robots.shield.hp))
  })
  it('légende des 4 aliens alignée sur GAME_CONFIG avec symboles distincts et mode daltonien', () => {
    expect(HELP_ALIENS).toHaveLength(4)
    const symbols = new Set(HELP_ALIENS.map((a) => a.symbol))
    expect(symbols.size).toBe(4)
    for (const a of HELP_ALIENS) {
      expect(a.baseHp).toBe(GAME_CONFIG.aliens[a.id].baseHp)
    }
    expect(helpToneColor('danger', false)).toBe(colors.danger)
    expect(helpToneColor('danger', true)).toBe(themeColor('danger', true))
    expect(helpToneColor('fast', true)).toBe(themeColor('fast', true))
  })
  it('pastilles de résumé et contrôles rapides dérivés de GAME_CONFIG', () => {
    const base = helpSummaryPills(false)
    expect(base.map((p) => p.id)).toEqual(['grid', 'energy', 'recycle'])
    expect(base[0].label).toContain(`${GAME_CONFIG.grid.lanes}×${GAME_CONFIG.grid.cols}`)
    expect(base[1].label).toContain(String(GAME_CONFIG.energy.start))
    expect(base[2].label).toContain(String(Math.round(GAME_CONFIG.recycleRefundRatio * 100)))

    const cb = helpSummaryPills(true)
    expect(cb.map((p) => p.id)).toEqual(['grid', 'energy', 'recycle', 'colorblind'])

    expect(HELP_CONTROLS).toHaveLength(3)
  })
})
