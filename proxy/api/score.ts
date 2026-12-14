import { cache, fail, json, preflight, rateLimit, redis, redisConfigured } from '../lib/http';
import type { DailyLevel } from '../lib/level';
import { RATE_LIMIT_SCORE_PER_MIN } from '../lib/balance';
import { log, shortWallet } from '../lib/log';
import { SCORE_CONFIG, createUpstashStore, handleScoreSubmission } from '../lib/score';

/**
 * POST /api/score — body { message, signature, publicKey } :
 *   message = "RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID" signé (ed25519) par le wallet (MWA signMessages).
 * Vérifie la signature (tweetnacl + bs58), la date du jour (UTC), le nonce unique, la plausibilité du score
 * (borné par le niveau du jour en cache), le quota (10 envois / jour / wallet), garde le meilleur score par wallet.
 */
export async function POST(req: Request): Promise<Response> {
  const limited = await rateLimit(req, { name: 'score', limit: RATE_LIMIT_SCORE_PER_MIN });
  if (limited) return limited;

  // Garde-fous avant de lire le corps : taille annoncée et type de contenu.
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > SCORE_CONFIG.limits.bodyBytes) return fail(req, 413, 'payload_too_large');
  const ctype = (req.headers.get('content-type') ?? '').toLowerCase();
  if (ctype && !ctype.includes('json') && !ctype.includes('text/plain')) return fail(req, 415, 'unsupported_media_type');

  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > SCORE_CONFIG.limits.bodyBytes) return fail(req, 413, 'payload_too_large');
    body = JSON.parse(text);
  } catch {
    return fail(req, 400, 'bad_input');
  }

  // Sans Redis (variables Upstash absentes) : les scores signés ne peuvent pas être stockés.
  if (!redisConfigured()) return fail(req, 503, 'score_storage_unavailable');

  try {
    const r = redis();
    const res = await handleScoreSubmission(body, createUpstashStore(r), Date.now, {
      getLevel: async (date) => (await cache.get<DailyLevel>(SCORE_CONFIG.keys.level(date))) ?? null,
    });
    const b = (body ?? {}) as Record<string, unknown>;
    log(res.status === 200 ? 'info' : 'warn', 'score_submission', {
      status: res.status,
      error: typeof res.json.error === 'string' ? res.json.error : null,
      wallet: shortWallet(b.publicKey ?? b.wallet),
      improved: res.json.improved === true,
    });
    return json(req, res.json, res.status, { 'cache-control': 'no-store' });
  } catch {
    log('error', 'score_unavailable');
    return fail(req, 503, 'unavailable');
  }
}

export function GET(req: Request): Response {
  return fail(req, 405, 'method_not_allowed');
}

export function OPTIONS(req: Request): Response {
  return preflight(req);
}
