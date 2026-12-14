import { cache, fail, json, rateLimit, redis, redisConfigured } from '../lib/http';
import type { DailyLevel } from '../lib/level';
import { SCORE_CONFIG, createUpstashStore, handleScoreSubmission } from '../lib/score';

/**
 * POST /api/score — body { message, signature, publicKey } :
 *   message = "RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID" signé (ed25519) par le wallet (MWA signMessages).
 * Vérifie la signature (tweetnacl + bs58), la date du jour (UTC), le nonce unique, la plausibilité du score
 * (borné par le niveau du jour en cache), le quota (10 envois / jour / wallet), garde le meilleur score par wallet.
 */
export async function POST(req: Request): Promise<Response> {
  const limited = await rateLimit(req);
  if (limited) return limited;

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
    return json(req, res.json, res.status, { 'cache-control': 'no-store' });
  } catch {
    return fail(req, 503, 'unavailable');
  }
}

export function GET(req: Request): Response {
  return fail(req, 405, 'method_not_allowed');
}
