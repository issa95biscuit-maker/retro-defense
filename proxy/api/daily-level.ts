import { fetchMarkets, fetchSol } from '../lib/coingecko';
import { fail, json, rateLimit, redis } from '../lib/http';
import { generateLevel, utcDate, type DailyLevel } from '../lib/level';

const TTL_S = 3 * 24 * 3600;

/** GET /api/daily-level — même niveau pour tout le monde, calculé une fois par jour UTC. */
export async function GET(req: Request): Promise<Response> {
  const limited = await rateLimit(req);
  if (limited) return limited;

  const now = new Date();
  const date = utcDate(now);
  const key = `rd:level:${date}`;
  const cacheHeaders = { 'cache-control': 'public, max-age=60, s-maxage=300' };

  try {
    const cached = await redis().get<DailyLevel>(key);
    if (cached) return json(req, cached, 200, cacheHeaders);
  } catch {
    /* Redis indisponible : on tente quand même CoinGecko */
  }

  try {
    const [coins, sol] = await Promise.all([fetchMarkets(), fetchSol()]);
    if (!Array.isArray(coins) || coins.length === 0) throw new Error('empty');
    const level = generateLevel(coins, sol, now);
    try {
      // NX : si un autre appel a déjà écrit le niveau du jour, on garde le sien (même niveau pour tous).
      const set = await redis().set(key, level, { nx: true, ex: TTL_S });
      if (set === null) {
        const existing = await redis().get<DailyLevel>(key);
        if (existing) return json(req, existing, 200, cacheHeaders);
      }
      await redis().set('rd:level:last', level, { ex: TTL_S * 3 });
    } catch {
      /* stockage impossible : on renvoie quand même le niveau calculé */
    }
    return json(req, level, 200, cacheHeaders);
  } catch {
    // CoinGecko ne répond pas : dernier niveau connu, marqué « stale ».
    try {
      const last = await redis().get<DailyLevel>('rd:level:last');
      if (last) return json(req, { ...last, stale: true }, 200, { 'cache-control': 'no-store' });
    } catch {
      /* rien */
    }
    return json(req, { available: false }, 200, { 'cache-control': 'no-store' });
  }
}

export function POST(req: Request): Response {
  return fail(req, 405, 'method_not_allowed');
}
