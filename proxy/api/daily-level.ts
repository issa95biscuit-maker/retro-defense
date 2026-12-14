import { coingeckoSource, fetchMarkets, fetchSol } from '../lib/coingecko';
import { cache, fail, json, preflight, rateLimit } from '../lib/http';
import { generateLevel, utcDate, type DailyLevel } from '../lib/level';
import { log } from '../lib/log';
import { dailyLevelHeaders, shortCacheHeaders } from '../lib/cacheHeaders';

const TTL_S = 3 * 24 * 3600;

/** En-tête informatif (aucun secret) : 'pro' (clé posée) ou 'public' (API sans clé). */
const srcHeader = (s?: string): Record<string, string> => (s ? { 'x-data-source': s } : {});

type SourcedLevel = DailyLevel & { source?: 'pro' | 'public' };

/** GET /api/daily-level — même niveau pour tout le monde, calculé une fois par jour UTC. */
export async function GET(req: Request): Promise<Response> {
  const limited = await rateLimit(req);
  if (limited) return limited;

  const now = new Date();
  const date = utcDate(now);
  const key = `rd:level:${date}`;
  const cacheHeaders = dailyLevelHeaders(now);

  try {
    const cached = await cache.get<SourcedLevel>(key);
    if (cached) return json(req, cached, 200, { ...cacheHeaders, ...srcHeader(cached.source) });
  } catch {
    /* Redis indisponible : on tente quand même CoinGecko */
  }

  try {
    const [coins, sol] = await Promise.all([fetchMarkets(), fetchSol()]);
    if (!Array.isArray(coins) || coins.length === 0) throw new Error('empty');
    const level: SourcedLevel = { ...generateLevel(coins, sol, now), source: coingeckoSource() };
    // Un niveau sans aucune vague (données CoinGecko inexploitables) n'est ni figé ni mis en cache : indisponible, on réessaie vite.
    if (level.waves.length === 0) {
      log('warn', 'level_without_waves', { coins: coins.length });
      throw new Error('no_waves');
    }
    log('info', 'level_generated', { date, waves: level.waves.length, boss: level.boss !== null, source: level.source });
    try {
      // NX : si un autre appel a déjà écrit le niveau du jour, on garde le sien (même niveau pour tous).
      const set = await cache.set(key, level, { nx: true, ex: TTL_S });
      if (set === null) {
        const existing = await cache.get<SourcedLevel>(key);
        if (existing) return json(req, existing, 200, { ...cacheHeaders, ...srcHeader(existing.source) });
      }
      await cache.set('rd:level:last', level, { ex: TTL_S * 3 });
    } catch {
      /* stockage impossible : on renvoie quand même le niveau calculé */
    }
    return json(req, level, 200, { ...cacheHeaders, ...srcHeader(level.source) });
  } catch {
    // CoinGecko ne répond pas (ou limite de débit 429) : dernier niveau connu, marqué « stale ».
    try {
      const last = await cache.get<SourcedLevel>('rd:level:last');
      if (last) log('warn', 'level_served_stale', { date, lastDate: last.date });
      if (last) return json(req, { ...last, stale: true }, 200, { ...shortCacheHeaders(), ...srcHeader(last.source) });
    } catch {
      /* rien */
    }
    return json(req, { available: false }, 200, shortCacheHeaders());
  }
}

export function POST(req: Request): Response {
  return fail(req, 405, 'method_not_allowed');
}

export function OPTIONS(req: Request): Response {
  return preflight(req);
}
