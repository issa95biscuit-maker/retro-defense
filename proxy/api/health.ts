import { coingeckoSource } from '../lib/coingecko';
import { json, preflight, rateLimit, redisConfigured } from '../lib/http';
import { API_VERSION } from '../lib/version';

/**
 * GET /api/health — état du proxy, sans aucun secret :
 * version, commit court, source CoinGecko (pro | public), Redis oui/non, environnement et région Vercel.
 */
export async function GET(req: Request): Promise<Response> {
  const limited = await rateLimit(req, { name: 'health', limit: 60 });
  if (limited) return limited;
  const redisOn = redisConfigured();
  return json(
    req,
    {
      ok: true,
      version: API_VERSION,
      commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || null,
      env: process.env.VERCEL_ENV ?? null,
      region: process.env.VERCEL_REGION ?? null,
      upstream: { source: coingeckoSource() },
      redis: redisOn,
      features: { leaderboard: redisOn, scoreSubmission: redisOn },
      time: new Date().toISOString(),
    },
    200,
    { 'cache-control': 'no-store' },
  );
}

export function OPTIONS(req: Request): Response {
  return preflight(req);
}
