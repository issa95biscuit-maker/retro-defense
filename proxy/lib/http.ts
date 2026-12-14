import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

let _redis: Redis | null = null;
export function redis(): Redis {
  // Lit UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN (posés dans Vercel).
  if (!_redis) _redis = Redis.fromEnv();
  return _redis;
}

let _limiter: Ratelimit | null = null;
function limiter(): Ratelimit {
  if (!_limiter) {
    _limiter = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(30, '1 m'), // 30 requêtes / minute / IP
      prefix: 'rd:rl',
    });
  }
  return _limiter;
}

/**
 * CORS limité : l'appli native n'en a pas besoin. On n'autorise un navigateur
 * que si ALLOWED_ORIGIN est défini (optionnel), sinon aucun en-tête CORS.
 */
function corsHeaders(req: Request): Record<string, string> {
  const allowed = process.env.ALLOWED_ORIGIN;
  const origin = req.headers.get('origin');
  if (allowed && origin === allowed) {
    return { 'access-control-allow-origin': allowed, vary: 'Origin' };
  }
  return {};
}

export function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      ...corsHeaders(req),
      ...extra,
    },
  });
}

/** Erreur propre, sans détail interne. */
export function fail(req: Request, status: number, error: string): Response {
  return json(req, { error }, status, { 'cache-control': 'no-store' });
}

function clientIp(req: Request): string {
  return req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}

/** Renvoie une Response 429 si la limite est atteinte, sinon null. */
export async function rateLimit(req: Request): Promise<Response | null> {
  try {
    const { success } = await limiter().limit(clientIp(req));
    return success ? null : fail(req, 429, 'too_many_requests');
  } catch {
    return null; // si Redis est indisponible, on ne bloque pas le jeu
  }
}
