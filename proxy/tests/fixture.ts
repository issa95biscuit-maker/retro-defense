// Données de TEST uniquement (fausses valeurs), au format de /coins/markets. Jamais servies aux joueurs.
import type { MarketCoin } from '../lib/level';

const c = (
  id: string,
  change: number | null,
  volume: number | null,
  marketCap: number | null = 1e8,
): MarketCoin => ({
  id,
  symbol: id.slice(0, 4),
  name: id.toUpperCase(),
  image: `https://example.test/${id}.png`,
  total_volume: volume,
  market_cap: marketCap,
  market_cap_rank: null,
  price_change_percentage_24h: change,
  price_change_percentage_24h_in_currency: change,
  last_updated: '2026-12-11T08:00:00.000Z',
});

/** 40 tokens triés par market cap décroissante (rang = index + 1). */
export function fixtureCoins(): MarketCoin[] {
  const list: MarketCoin[] = [];
  for (let i = 0; i < 40; i++) list.push(c(`tok${i + 1}`, 0.5, 2_000_000));
  list[2] = c('bigdrop', -8, 60_000_000); // rang 3 → Tank, 4+12=16 → plafonné à 12
  list[34] = c('rugged', -32, 3_000_000); // rang 35, -32 % → Volant + boss
  list[35] = c('slide', -9, 10_000_000); // rang 36 → Rapide
  list[36] = c('dip', -4, 1_000_000);
  list[37] = c('meh', -2, 700_000);
  list[38] = c('tiny', -1.5, 600_000);
  list[39] = c('deadcoin', -60, 10_000); // volume trop faible → ignoré
  list[10] = c('moon', 72, 5_000_000); // bonus plafonné à 50
  list[11] = c('up', 12.346, 5_000_000);
  list[12] = c('upup', 7, 5_000_000);
  list[13] = c('nodata', null, 5_000_000); // variation absente → ignoré
  return list;
}
