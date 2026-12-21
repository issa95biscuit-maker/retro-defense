import { describe, expect, it } from '@jest/globals'
import { GAME_CONFIG } from './game/config'
import { HELP_ALIENS, HELP_CARDS, HELP_ROBOTS, helpToneColor, shouldAutoShowHelp } from './help'
import { colors, themeColor } from './theme'

describe('aide « Comment jouer »', () => {
  it('ouverture automatique une seule fois', () => {
    expect(shouldAutoShowHelp(null)).toBe(true)
    expect(shouldAutoShowHelp('')).toBe(true)
    expect(shouldAutoShowHelp('1')).toBe(false)
  })
  it('4 cartes courtes : poser, énergie, recycler / base, Cockpit', () => {
    expect(HELP_CARDS).toHaveLength(4)
    for (const c of HELP_CARDS) {
      expect(c.title.length).toBeGreaterThan(0)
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
  it('fiches robots alignées sur GAME_CONFIG', () => {
    expect(HELP_ROBOTS).toHaveLength(3)
    const byType = Object.fromEntries(HELP_ROBOTS.map((r) => [r.type, r]))
    expect(byType.generator.cost).toBe(GAME_CONFIG.robots.generator.cost)
    expect(byType.laser.cost).toBe(GAME_CONFIG.robots.laser.cost)
    expect(byType.shield.cost).toBe(GAME_CONFIG.robots.shield.cost)
    expect(byType.generator.role).toContain(String(GAME_CONFIG.robots.generator.energyAmount))
    expect(byType.shield.role).toContain(String(GAME_CONFIG.robots.shield.hp))
  })
  it('légende des 4 aliens avec symboles distincts et support mode daltonien', () => {
    expect(HELP_ALIENS).toHaveLength(4)
    const symbols = new Set(HELP_ALIENS.map((a) => a.symbol))
    expect(symbols.size).toBe(4)
    expect(helpToneColor('danger', false)).toBe(colors.danger)
    expect(helpToneColor('danger', true)).toBe(themeColor('danger', true))
    expect(helpToneColor('fast', true)).toBe(themeColor('fast', true))
  })
})
