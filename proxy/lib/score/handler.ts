import { SCORE_CONFIG, ScoreConfig } from './config';
import { ScoreLevel } from './plausibility';
import { ScoreStore } from './store';
import { Clock, ScoreErrorCode, verifyScoreSubmission } from './verify';

export type HandlerErrorCode = ScoreErrorCode | 'nonce_reused' | 'too_many_submissions' | 'unavailable';

export interface HandlerResponse {
  status: number;
  json: Record<string, unknown>;
}

export interface HandlerOptions {
  /** Level of the day (to bound the score), or a loader called with the message date. */
  level?: ScoreLevel | null;
  getLevel?: (date: string) => Promise<ScoreLevel | null | undefined>;
  config?: ScoreConfig;
}

/** Public error texts: generic, never any internal detail. */
const MESSAGES: Record<HandlerErrorCode, string> = {
  bad_input: 'Requête invalide.',
  wallet_mismatch: 'Requête invalide.',
  date_mismatch: 'Le message doit porter la date du jour (UTC).',
  bad_signature: 'Signature invalide.',
  nonce_reused: 'Ce message a déjà été utilisé.',
  implausible_score: 'Score refusé.',
  too_many_submissions: 'Trop d’envois aujourd’hui.',
  unavailable: 'Service momentanément indisponible.',
};

function error(code: HandlerErrorCode, cfg: ScoreConfig): HandlerResponse {
  return { status: cfg.http[code], json: { ok: false, error: code, message: MESSAGES[code] } };
}

/**
 * POST /api/score handler body.
 * body = { message, signature, publicKey } (`wallet` accepted as an alias of publicKey).
 * Order: cheap checks and signature first, THEN nonce (SET NX), THEN daily counter, THEN best score.
 * A refused submission (bad signature, wrong date...) consumes neither the nonce nor the quota.
 *
 * 200 {ok, date, score, best, improved} | 400 bad input / wrong date | 401 bad signature |
 * 409 nonce reused | 422 implausible score | 429 too many submissions | 503 storage down.
 */
export async function handleScoreSubmission(
  body: unknown,
  store: ScoreStore,
  clock: Clock = Date.now,
  options: HandlerOptions = {},
): Promise<HandlerResponse> {
  const cfg = options.config ?? SCORE_CONFIG;
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return error('bad_input', cfg);
  const b = body as Record<string, unknown>;
  const message = b.message;
  const signature = b.signature;
  const wallet = b.publicKey ?? b.wallet;
  if (typeof message !== 'string' || typeof signature !== 'string' || typeof wallet !== 'string') {
    return error('bad_input', cfg);
  }

  try {
    let level = options.level ?? null;
    if (!options.level && options.getLevel) {
      const dateInMessage = /date:(\d{4}-\d{2}-\d{2})/.exec(message)?.[1];
      if (dateInMessage) level = (await options.getLevel(dateInMessage)) ?? null;
    }

    const res = verifyScoreSubmission({ message, signature, wallet }, { clock, level, config: cfg });
    if (!res.ok) return error(res.code, cfg);
    const { date, score, nonce } = res.data;

    const fresh = await store.setIfAbsent(cfg.keys.nonce(nonce), '1', cfg.nonceTtlSec);
    if (!fresh) return error('nonce_reused', cfg);

    const subsKey = cfg.keys.submissions(date, wallet);
    const count = await store.incr(subsKey);
    if (count === 1) await store.expire(subsKey, cfg.submissionsTtlSec);
    if (count > cfg.maxSubmissionsPerDay) return error('too_many_submissions', cfg);

    const lbKey = cfg.keys.leaderboard(date);
    const previous = await store.zscore(lbKey, wallet);
    await store.zaddGt(lbKey, score, wallet);
    await store.expire(lbKey, cfg.leaderboardTtlSec);
    const best = previous === null ? score : Math.max(previous, score);
    return { status: 200, json: { ok: true, date, score, best, improved: previous === null || score > previous } };
  } catch {
    return error('unavailable', cfg);
  }
}
