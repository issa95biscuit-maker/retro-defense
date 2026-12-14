import { fail, json, preflight, rateLimit, redis, redisConfigured } from '../lib/http';

/** GET /api/leaderboard?date=AAAA-MM-JJ — top 50 du jour (meilleur score par wallet). */
export async function GET(req: Request): Promise<Response> {
  const limited = await rateLimit(req);
  if (limited) return limited;

  const date = new URL(req.url).searchParams.get('date') ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(req, 400, 'invalid_date');

  // Sans Redis (variables Upstash absentes) : pas de classement, réponse propre.
  if (!redisConfigured()) {
    return json(req, { date, available: false, top: [] }, 200, { 'cache-control': 'no-store' });
  }

  try {
    const rows = await redis().zrange<string[]>(`rd:lb:${date}`, 0, 49, { rev: true, withScores: true });
    const top: { rank: number; wallet: string; score: number }[] = [];
    for (let i = 0; i + 1 < rows.length; i += 2) {
      top.push({ rank: top.length + 1, wallet: String(rows[i]), score: Number(rows[i + 1]) });
    }
    return json(req, { date, top }, 200, { 'cache-control': 'no-store' });
  } catch {
    return fail(req, 503, 'leaderboard_unavailable');
  }
}

export function OPTIONS(req: Request): Response {
  return preflight(req);
}
