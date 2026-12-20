import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { RATE_LIMIT_PER_MIN } from './balance';
import { log } from './log';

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

const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

const limiters = new Map<string, Ratelimit>();
function limiter(name: string, limit: number): Ratelimit {
  const k = name + ':' + limit;
  let l = limiters.get(k);
  if (!l) {
    l = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(limit, '1 m'),
      prefix: name === 'default' ? 'rd:rl' : 'rd:rl:' + name,
    });
    limiters.set(k, l);
  }
  return l;
}

/** Limiteur mémoire « souple » (par instance) : utilisé sans Redis. */
function memoryLimitOk(id: string, limit: number): boolean {
  const now = Date.now();
  const arr = (hits.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= limit) {
    hits.set(id, arr);
    return false;
  }
  arr.push(now);
  hits.set(id, arr);
  if (hits.size > 5000) hits.clear();
  return true;
}

/**
 * CORS : l'appli native n'en a pas besoin.
 * GET (niveau du jour, classement, santé) : le navigateur de la démo web peut lire la réponse.
 * POST (score signé) : seulement si ALLOWED_ORIGIN correspond, comme avant.
 */
function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  if (!origin) return {};
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return { 'access-control-allow-origin': origin, vary: 'Origin' };
  }
  const allowed = process.env.ALLOWED_ORIGIN;
  if (allowed && origin === allowed) {
    return { 'access-control-allow-origin': allowed, vary: 'Origin' };
  }
  return {};
}

/** En-têtes de sécurité sur toutes les réponses (API JSON : rien à afficher, rien à encadrer). */
export const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'cross-origin',
  'permissions-policy': 'interest-cohort=()',
};

/** Réponse à OPTIONS (préflight). Sans ALLOWED_ORIGIN : 204 sans en-tête CORS (l'appli native n'en a pas besoin). */
export function preflight(req: Request): Response {
  const cors = corsHeaders(req);
  const extra: Record<string, string> = Object.keys(cors).length
    ? {
        ...cors,
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '86400',
      }
    : {};
  return new Response(null, { status: 204, headers: { ...SECURITY_HEADERS, 'cache-control': 'no-store', ...extra } });
}

export function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...corsHeaders(req),
      ...extra,
    },
  });
}

/** Erreur propre, sans détail interne. */
export function fail(req: Request, status: number, error: string): Response {
  return json(req, { ok: false, error }, status, { 'cache-control': 'no-store' });
}

function clientIp(req: Request): string {
  return req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}

export interface RateLimitOptions {
  /** Nom du compteur (un compteur par route sensible). */
  name?: string;
  /** Requêtes par minute et par IP. */
  limit?: number;
}

/** Renvoie une Response 429 si la limite est atteinte, sinon null. Redis si configuré, sinon mémoire souple. */
export async function rateLimit(req: Request, opts: RateLimitOptions = {}): Promise<Response | null> {
  const name = opts.name ?? 'default';
  const limit = opts.limit ?? RATE_LIMIT_PER_MIN;
  const id = name + ':' + clientIp(req);
  let ok = true;
  if (!redisConfigured()) {
    ok = memoryLimitOk(id, limit);
  } else {
    try {
      ok = (await limiter(name, limit).limit(clientIp(req))).success;
    } catch {
      // Redis en erreur : repli sur la limite mémoire plutôt que rien
      ok = memoryLimitOk(id, limit);
    }
  }
  if (ok) return null;
  log('warn', 'rate_limited', { route: name });
  const res = fail(req, 429, 'too_many_requests');
  res.headers.set('retry-after', '60');
  return res;
}
