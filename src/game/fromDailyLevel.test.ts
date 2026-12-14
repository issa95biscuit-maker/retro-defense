import { describe, expect, test } from '@jest/globals'
import { fromDailyLevel } from './fromDailyLevel'
import { normalizeLevel } from './levels'
import { createGame } from './engine'
import type { DailyLevel, TokenInfo } from './level-types'

const tok = (id: string, change24h: number | null = null): TokenInfo => ({
  id,
  symbol: id,
  name: id,
  image: null,
  change24h,
  volume24h: null,
  marketCap: null,
  categoryRank: 1,
})

// Données de TEST (pas de vraies données de marché).
const level: DailyLevel = {
  available: true,
  stale: false,
  date: '2026-12-15',
  dataTimestamp: null,
  generatedAt: '2026-12-15T00:00:00Z',
  sol: { change24h: -2, price: null },
  bearMarket: true,
  waveIntervalS: 22.5,
  waves: [
    { index: 0, token: tok('a', -30), alienType: 'tank', hp: 450, count: 6 },
    { index: 1, token: tok('b', -10), alienType: 'volant', hp: 150, count: 5 },
    { index: 2, token: tok('c'), alienType: 'rapide', hp: 100, count: 4 },
  ],
  robotBuffs: [
    { robot: 'generateur', token: tok('x', 12), bonusPct: 12 },
    { robot: 'laser', token: tok('y', 30), bonusPct: 30 },
  ],
  boss: { token: tok('a', -30), hp: 4000 },
  attribution: { text: 'Data by CoinGecko', url: 'https://www.coingecko.com' },
  disclaimer: 'x',
}

describe('fromDailyLevel', () => {
  test('mappe vagues, bonus, boss, intervalle', () => {
    const input = fromDailyLevel(level)
    expect(input.waves).toHaveLength(3)
    expect(input.waves[0].aliens[0]).toEqual({ type: 'tank', hp: 450, count: 6 })
    expect(input.robotBonuses).toEqual({ generator: 12, laser: 30 })
    expect(input.boss).toEqual({ hp: 4000 })
    expect(input.waveIntervalSec).toBe(22.5)
    const n = normalizeLevel(input)
    expect(n.waves[1].aliens[0].type).toBe('flyer')
    expect(n.robotBonuses).toEqual({ generator: 12, laser: 30, shield: 0 })
  })

  test('null reste null → défauts du moteur', () => {
    const input = fromDailyLevel({
      ...level,
      waveIntervalS: null as unknown as number,
      boss: { token: tok('a'), hp: null as unknown as number },
      robotBuffs: [{ robot: 'bouclier', token: tok('z'), bonusPct: null as unknown as number }],
      waves: [{ index: 0, token: tok('a'), alienType: 'rapide', hp: null as unknown as number, count: 3 }],
    })
    expect(input.waveIntervalSec).toBeNull()
    expect(input.robotBonuses?.shield).toBeNull()
    expect(input.boss).toEqual({ hp: null })
    expect(input.waves[0].aliens[0].hp).toBeNull()
    const n = normalizeLevel(input)
    expect(n.waveIntervalSec).toBe(25)
    expect(n.waves[0].aliens[0].hp).toBe(100)
    expect(n.robotBonuses.shield).toBe(0)
    expect(n.boss?.hp).toBe(4000)
  })

  test('sans boss et le moteur démarre', () => {
    const input = fromDailyLevel({ ...level, boss: null, waves: [] })
    expect(input.boss).toBeNull()
    const s = createGame(input)
    expect(s.status).toBe('playing')
  })
})

describe('niveau JSON dégradé (n/d)', () => {
  test('une vague nulle ou sans jeton ne plante pas et garde l’index', () => {
    const lvl = fromDailyLevel({
      date: '2026-12-15',
      waveIntervalS: null,
      waves: [null, { index: 1, token: null, alienType: 'tank', hp: null, count: 3 }],
      robotBuffs: null,
      boss: null,
    } as unknown as Parameters<typeof fromDailyLevel>[0])
    expect(lvl.waves).toHaveLength(2)
    expect(lvl.waves[0].aliens).toEqual([])
    expect(lvl.waves[1].aliens[0]).toEqual({ type: 'tank', hp: null, count: 3 })
    expect(lvl.waveIntervalSec).toBeNull()
  })
})
