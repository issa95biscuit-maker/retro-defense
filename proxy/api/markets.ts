import { coingeckoSource, fetchMarkets } from '../lib/coingecko';
import { cache, fail, json, preflight, rateLimit } from '../lib/http';

const KEY = 'rd:markets';

interface Slim {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price: number | null;
  change24h: number | null;
  volume24h: number | null;
  marketCap: number | null;
  lastUpdated: string | null;
}

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** GET /api/markets — liste brute pour l'écran briefing, en cache 60 s. */
export async function GET(req: Request): Promise<Response> {
  const limited = await rateLimit(req);
  if (limited) return limited;
  const headers = { 'cache-control': 'public, max-age=60, s-maxage=60' };

  try {
    const cached = await cache.get<{ fetchedAt: string; coins: Slim[] }>(KEY);
    if (cached) return json(req, cached, 200, headers);
  } catch {
    /* continue */
  }

  try {
    const raw = await fetchMarkets();
    const body = {
      source: coingeckoSource(),
      fetchedAt: new Date().toISOString(),
      attribution: { text: 'Data by CoinGecko', url: 'https://www.coingecko.com' },
      coins: raw.map(
        (c): Slim => ({
          id: c.id,
          symbol: (c.symbol ?? '').toUpperCase(),
          name: c.name,
          image: c.image ?? null,
          price: n((c as { current_price?: unknown }).current_price),
          change24h: n(c.price_change_percentage_24h_in_currency) ?? n(c.price_change_percentage_24h),
          volume24h: n(c.total_volume),
          marketCap: n(c.market_cap),
          lastUpdated: c.last_updated ?? null,
        }),
      ),
    };
    try {
      await cache.set(KEY, body, { ex: 60 });
    } catch {
      /* rien */
    }
    return json(req, body, 200, headers);
  } catch {
    return fail(req, 503, 'market_data_unavailable');
  }
}

export function OPTIONS(req: Request): Response {
  return preflight(req);
}
