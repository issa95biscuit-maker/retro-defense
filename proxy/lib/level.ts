/**
 * Génération du niveau du jour — fonction PURE (aucun appel réseau), testée avec Jest.
 * Entrée : la réponse brute de /coins/markets + la variation 24 h du SOL.
 */
import * as B from './balance';

/** Sous-ensemble des champs de /coins/markets utilisés (tous potentiellement null). */
export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image?: string | null;
  total_volume?: number | null;
  market_cap?: number | null;
  market_cap_rank?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  last_updated?: string | null;
}

export type AlienType = 'rapide' | 'tank' | 'volant';
export type RobotId = (typeof B.BUFFED_ROBOTS)[number];

export interface TokenInfo {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  change24h: number | null;
  volume24h: number | null;
  marketCap: number | null;
  categoryRank: number; // position (1 = plus grosse market cap) dans la catégorie
}

export interface Wave {
  index: number;
  token: TokenInfo;
  alienType: AlienType;
  hp: number;
  count: number;
}

export interface RobotBuff {
  robot: RobotId;
  token: TokenInfo;
  bonusPct: number;
}

export interface DailyLevel {
  available: true;
  stale: boolean;
  date: string; // AAAA-MM-JJ (UTC)
  dataTimestamp: string | null; // heure des données CoinGecko (la plus récente)
  generatedAt: string;
  sol: { change24h: number | null; price: number | null };
  bearMarket: boolean;
  waveIntervalS: number;
  waves: Wave[];
  robotBuffs: RobotBuff[];
  boss: { token: TokenInfo; hp: number } | null;
  attribution: { text: 'Data by CoinGecko'; url: 'https://www.coingecko.com' };
  disclaimer: string;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round2 = (v: number) => Math.round(v * 100) / 100;

export function utcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function toToken(c: MarketCoin, categoryRank: number): TokenInfo {
  return {
    id: c.id,
    symbol: (c.symbol ?? '').toUpperCase(),
    name: c.name ?? c.id,
    image: c.image ?? null,
    change24h: num(c.price_change_percentage_24h_in_currency) ?? num(c.price_change_percentage_24h),
    volume24h: num(c.total_volume),
    marketCap: num(c.market_cap),
    categoryRank,
  };
}

export function alienTypeFor(t: TokenInfo): AlienType {
  if (t.categoryRank <= B.TANK_TOP_RANK) return 'tank';
  if ((t.change24h ?? 0) <= -B.FLYER_DROP_PCT) return 'volant';
  return 'rapide';
}

export function hpFor(type: AlienType, change: number): number {
  const mult = Math.min(1 + Math.abs(change) / B.HP_CHANGE_DIVISOR, B.HP_MULT_CAP);
  return Math.round(B.BASE_HP[type] * mult);
}

export function countFor(volume: number, type?: AlienType): number {
  const cap = type === 'tank' ? B.TANK_MAX_COUNT : B.MAX_COUNT;
  return Math.min(B.BASE_COUNT + Math.round(volume / B.VOLUME_PER_ALIEN), cap);
}

export function generateLevel(
  coins: MarketCoin[],
  sol: { change24h: number | null; price: number | null },
  now: Date,
): DailyLevel {
  // Rang dans la catégorie = position dans la liste triée par market cap décroissante.
  const tokens = coins.map((c, i) => toToken(c, i + 1));

  // Seuls les tokens avec une variation ET un volume connus et suffisants sont jouables.
  const eligible = tokens.filter(
    (t) => t.change24h !== null && t.volume24h !== null && t.volume24h >= B.MIN_VOLUME,
  );

  const bearMarket = sol.change24h !== null && sol.change24h < 0;
  const waveCount = B.ALIEN_WAVES + (bearMarket ? B.BEAR_EXTRA_WAVES : 0);

  // Plus fortes baisses d'abord.
  const byDrop = [...eligible].sort((a, b) => a.change24h! - b.change24h!);
  const alienTokens = byDrop.slice(0, waveCount);
  const alienIds = new Set(alienTokens.map((t) => t.id));

  const waves: Wave[] = alienTokens.map((token, index) => {
    const alienType = alienTypeFor(token);
    return {
      index,
      token,
      alienType,
      hp: hpFor(alienType, token.change24h!),
      count: countFor(token.volume24h!, alienType),
    };
  });

  // Plus fortes hausses (positives uniquement), hors tokens déjà aliens.
  const byRise = [...eligible]
    .filter((t) => t.change24h! > 0 && !alienIds.has(t.id))
    .sort((a, b) => b.change24h! - a.change24h!);
  const robotBuffs: RobotBuff[] = [];
  B.BUFFED_ROBOTS.forEach((robot, i) => {
    const token = byRise[i];
    if (token) robotBuffs.push({ robot, token, bonusPct: round2(Math.min(token.change24h!, B.BUFF_CAP_PCT)) });
  });

  const worst = byDrop[0];
  const boss =
    worst && worst.change24h! <= -B.BOSS_DROP_PCT
      ? { token: worst, hp: B.BOSS_HP_MULT * B.BOSS_HP_BASE }
      : null;

  const times = coins
    .map((c) => (c.last_updated ? Date.parse(c.last_updated) : NaN))
    .filter((t) => Number.isFinite(t));
  const dataTimestamp = times.length ? new Date(Math.max(...times)).toISOString() : null;

  return {
    available: true,
    stale: false,
    date: utcDate(now),
    dataTimestamp,
    generatedAt: now.toISOString(),
    sol,
    bearMarket,
    waveIntervalS: round2(B.WAVE_INTERVAL_S * (bearMarket ? B.BEAR_INTERVAL_FACTOR : 1)),
    waves,
    robotBuffs,
    boss,
    attribution: { text: 'Data by CoinGecko', url: 'https://www.coingecko.com' },
    disclaimer: 'Jeu basé sur des données de marché. Pas un conseil d\'achat ou de vente.',
  };
}
