/**
 * FICHIER PARTAGÉ — copie identique dans proxy/lib/score/message.ts et src/api/scoreMessage.ts
 * (un test vérifie que les deux fichiers sont identiques). Aucune dépendance.
 * Le format du message est un protocole (pas un réglage d'équilibrage) : ne le change pas sans toucher l'appli ET le proxy.
 */
export const SCORE_MESSAGE_FORMAT = {
  prefix: 'RETRO Defense',
  walletBytes: 32,
  walletMinChars: 32,
  walletMaxChars: 44,
  maxScoreDigits: 9,
} as const;
const FMT = SCORE_MESSAGE_FORMAT;

/**
 * The signed message. EXACT format (the app builds it with buildScoreMessage before MWA signMessages,
 * the proxy parses / verifies it):
 *
 *   RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID
 *
 * Pure, dependency-free (works in React Native and in the Vercel proxy).
 */

export interface ScoreMessageFields {
  /** YYYY-MM-DD, UTC day. */
  date: string;
  /** Non-negative integer. */
  score: number;
  /** Base58 Solana address. */
  wallet: string;
  /** UUID v4. */
  nonce: string;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BASE58_WALLET = new RegExp(
  `^[1-9A-HJ-NP-Za-km-z]{${FMT.walletMinChars},${FMT.walletMaxChars}}$`,
);
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MESSAGE = new RegExp(
  '^' +
    FMT.prefix +
    ' \\| date:(\\d{4}-\\d{2}-\\d{2})' +
    ' \\| score:(0|[1-9]\\d{0,' +
    (FMT.maxScoreDigits - 1) +
    '})' +
    ' \\| wallet:([1-9A-HJ-NP-Za-km-z]{' +
    FMT.walletMinChars +
    ',' +
    FMT.walletMaxChars +
    '})' +
    ' \\| nonce:([0-9a-fA-F-]{36})$',
);

export function isUuidV4(s: string): boolean {
  return UUID_V4.test(s);
}

export function isBase58Wallet(s: string): boolean {
  return BASE58_WALLET.test(s);
}

/** True for a real calendar date written YYYY-MM-DD (e.g. rejects 2026-02-30). */
export function isValidDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** "YYYY-MM-DD" of the UTC day for an epoch-ms timestamp. */
export function utcDate(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

/** Builds the exact message. Throws on invalid fields (prevents injecting separators). */
export function buildScoreMessage(f: ScoreMessageFields): string {
  if (!isValidDate(f.date)) throw new Error('invalid date (expected YYYY-MM-DD)');
  if (!Number.isInteger(f.score) || f.score < 0 || String(f.score).length > FMT.maxScoreDigits) {
    throw new Error('invalid score (expected a non-negative integer)');
  }
  if (!isBase58Wallet(f.wallet)) throw new Error('invalid wallet (expected base58 address)');
  if (!isUuidV4(f.nonce)) throw new Error('invalid nonce (expected UUID v4, lowercase)');
  return `${FMT.prefix} | date:${f.date} | score:${f.score} | wallet:${f.wallet} | nonce:${f.nonce}`;
}

/** Strict parse. Returns null if the message is not EXACTLY in the expected format. */
export function parseScoreMessage(message: string): ScoreMessageFields | null {
  if (typeof message !== 'string') return null;
  const m = MESSAGE.exec(message);
  if (!m) return null;
  const f: ScoreMessageFields = { date: m[1], score: Number(m[2]), wallet: m[3], nonce: m[4] };
  if (!isValidDate(f.date) || !isUuidV4(f.nonce)) return null;
  return f;
}
