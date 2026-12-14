import type { MarketCoin } from '../../proxy/lib/level'

/**
 * Jour de krach synthétique (données de TEST, pas du marché) : pire baisse -25 % sur un gros token
 * (rang 3, 90 M$ de volume) => boss Rug Mothership. Sert à garantir que même un jour de krach reste gagnable.
 */
export function crashCoins(): MarketCoin[] {
  const spec: Record<number, [number, number]> = {
    3: [-25, 90e6],
    8: [-12, 40e6],
    20: [-9, 30e6],
    35: [-18, 12e6],
    50: [-7, 8e6],
    60: [-6, 6e6],
    12: [-5, 20e6],
    5: [14, 30e6],
    15: [9, 20e6],
    25: [6, 10e6],
  }
  return Array.from({ length: 100 }, (_, i) => {
    const [chg, vol] = spec[i + 1] ?? [-1 + (i % 5) * 0.3, 2e6]
    return {
      id: 't' + i,
      symbol: 'tk' + i,
      name: 'Token ' + i,
      total_volume: vol,
      market_cap: 1e10 / (i + 1),
      price_change_percentage_24h: chg,
      last_updated: '2026-12-15T00:00:00Z',
    }
  })
}
