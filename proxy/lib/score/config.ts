import * as B from '../balance';
import { SCORE_MESSAGE_FORMAT } from './message';

/**
 * Configuration du module de score. Les réglages (quotas, TTL, plafonds de plausibilité) viennent
 * de proxy/lib/balance.ts ; ici seulement la plomberie (clés Redis, codes HTTP, limites de taille).
 * Aucun secret.
 */
export const SCORE_CONFIG = {
  /** First token of the signed message. */
  messagePrefix: SCORE_MESSAGE_FORMAT.prefix,
  /** Max accepted submissions per wallet and per (UTC) day. */
  maxSubmissionsPerDay: B.SCORE_MAX_SUBMISSIONS_PER_DAY,
  /** Redis TTLs, seconds. */
  nonceTtlSec: B.SCORE_NONCE_TTL_S,
  submissionsTtlSec: B.SCORE_SUBMISSIONS_TTL_S,
  leaderboardTtlSec: B.SCORE_LEADERBOARD_TTL_S,
  /** Redis key builders (the leaderboard route reads rd:lb:{date}). */
  keys: {
    nonce: (nonce: string) => `rd:nonce:${nonce}`,
    submissions: (date: string, wallet: string) => `rd:subs:${date}:${wallet}`,
    leaderboard: (date: string) => `rd:lb:${date}`,
    level: (date: string) => `rd:level:${date}`,
  },
  /** Size limits on the request body (reject garbage early). */
  limits: { message: 300, signature: 200, wallet: 64, bodyBytes: B.SCORE_MAX_BODY_BYTES },
  /** Wallet = base58 of a 32-byte ed25519 public key. */
  wallet: { bytes: SCORE_MESSAGE_FORMAT.walletBytes, minChars: SCORE_MESSAGE_FORMAT.walletMinChars, maxChars: SCORE_MESSAGE_FORMAT.walletMaxChars },
  /** Tolérance après 00:00 UTC : la date de la veille reste acceptée pendant ce délai (secondes). */
  dateGraceSec: B.SCORE_DATE_GRACE_S,
  signatureBytes: 64,
  plausibility: {
    killPoints: B.SCORE_KILL_POINTS,
    victoryBonus: B.SCORE_VICTORY_BONUS,
    energyCap: B.SCORE_ENERGY_CAP,
    cockpitCap: B.SCORE_COCKPIT_CAP,
    defaultMaxKills: B.SCORE_DEFAULT_MAX_KILLS,
    maxKillsCap: B.SCORE_MAX_KILLS_CAP,
    bossKills: B.SCORE_BOSS_KILLS,
    maxScoreDigits: SCORE_MESSAGE_FORMAT.maxScoreDigits,
  },
  /** HTTP status of each error code. */
  http: {
    bad_input: 400,
    wallet_mismatch: 400,
    date_mismatch: 400,
    bad_signature: 401,
    nonce_reused: 409,
    implausible_score: 422,
    too_many_submissions: 429,
    unavailable: 503,
  } as Record<string, number>,
};

export type ScoreConfig = typeof SCORE_CONFIG;
