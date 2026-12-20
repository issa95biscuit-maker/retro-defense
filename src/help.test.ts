import { describe, expect, it } from '@jest/globals'
import { HELP_CARDS, shouldAutoShowHelp } from './help'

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
})
