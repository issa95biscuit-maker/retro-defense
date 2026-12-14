import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

/** true si les deux variables Upstash sont posées. Sinon : cache mémoire par instance (mode sans Redis). */
export function redisConfigured(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

let _redis: Redis | null = null;
export function redis(): Redis {
  // Lit UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN (posés dans Vercel).
  if (!_redis) _redis = Redis.fromEnv();
  return _redis;
}

// ---------------------------------------------------------------- cache mémoire (sans Redis)

interface MemEntry {
  value: unknown;
  expiresAt: number | null;
}
const mem = new Map<string, MemEntry>();

function memPurge(key: string): void {
  const e = mem.get(key);
  if (e && e.expiresAt !== null && Date.now() >= e.expiresAt) mem.delete(key);
}

/** Vide le cache mémoire (tests). */
export function resetMemoryCache(): void {
  mem.clear();
  hits.clear();
}

/**
 * Lecture / écriture du cache, Redis si configuré, mémoire sinon.
 * Sans Redis configuré : mémoire de l'instance (un niveau par date UTC, figé à la première génération).
 * Redis configuré mais en erreur : l'erreur est propagée (comportement inchangé, géré par l'appelant).
 */
export const cache = {
  async get<T>(key: string): Promise<T | null> {
    if (redisConfigured()) return (await redis().get<T>(key)) ?? null;
    memPurge(key);
    const e = mem.get(key);
    return e ? (e.value as T) : null;
  },
  /** Renvoie 'OK' si écrit, null si NX a échoué (clé déjà présente). */
  async set(key: string, value: unknown, opts: { nx?: boolean; ex?: number } = {}): Promise<'OK' | null> {
    if (redisConfigured()) {
      const o: { nx?: true; ex?: number } = {};
      if (opts.nx) o.nx = true;
      if (opts.ex) o.ex = opts.ex;
      const r = await redis().set(key, value, o as never);
      return r === null ? null : 'OK';
    }
    memPurge(key);
    if (opts.nx && mem.has(key)) return null;
    mem.set(key, { value, expiresAt: opts.ex ? Date.now() + opts.ex * 1000 : null });
    return 'OK';
  },
};

// ---------------------------------------------------------------- limite de débit

const LIMIT = 30; // requêtes / minute / IP
const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

let _limiter: Ratelimit | null = null;
function limiter(): Ratelimit {
  if (!_limiter) {
    _limiter = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(LIMIT, '1 m'),
      prefix: 'rd:rl',
    });
  }
  return _limiter;
}

function memoryLimitOk(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= LIMIT) {
    hits.set(ip, arr);
    return false;
  }
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return true;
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
  if (!redisConfigured()) {
    return memoryLimitOk(clientIp(req)) ? null : fail(req, 429, 'too_many_requests');
  }
  try {
    const { success } = await limiter().limit(clientIp(req));
    return success ? null : fail(req, 429, 'too_many_requests');
  } catch {
    return null; // si Redis est indisponible, on ne bloque pas le jeu
  }
}
