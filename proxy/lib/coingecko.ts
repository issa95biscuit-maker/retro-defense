import { CATEGORY, PER_PAGE } from './balance';
import type { MarketCoin } from './level';

const BASE = 'https://pro-api.coingecko.com/api/v3';

async function cg<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error('missing_config');
  const url = `${BASE}${path}?${new URLSearchParams(params).toString()}`;
  const res = await fetch(url, {
    headers: { accept: 'application/json', 'x-cg-pro-api-key': key },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`upstream_${res.status}`); // jamais la clé ni l'URL complète
  return (await res.json()) as T;
}

/** GET /coins/markets — tokens de l'écosystème Solana, triés par market cap. */
export function fetchMarkets(): Promise<MarketCoin[]> {
  return cg<MarketCoin[]>('/coins/markets', {
    vs_currency: 'usd',
    category: CATEGORY,
    order: 'market_cap_desc',
    per_page: String(PER_PAGE),
    page: '1',
    price_change_percentage: '24h',
  });
}

/** GET /simple/price — prix et variation 24 h du SOL. */
export async function fetchSol(): Promise<{ price: number | null; change24h: number | null }> {
  const r = await cg<Record<string, { usd?: number; usd_24h_change?: number | null }>>('/simple/price', {
    ids: 'solana',
    vs_currencies: 'usd',
    include_24hr_change: 'true',
  });
  const s = r.solana ?? {};
  return {
    price: typeof s.usd === 'number' ? s.usd : null,
    change24h: typeof s.usd_24h_change === 'number' ? s.usd_24h_change : null,
  };
}
