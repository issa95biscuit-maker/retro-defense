import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { SCORE_CONFIG, ScoreConfig } from './config';
import { ScoreMessageFields, isBase58Wallet, parseScoreMessage, utcDate } from './message';
import { ScoreLevel, plausibleMaxScore } from './plausibility';

/** Epoch milliseconds. Injectable so tests control "today". Default: Date.now. */
export type Clock = () => number;

export type ScoreErrorCode =
  | 'bad_input'
  | 'wallet_mismatch'
  | 'date_mismatch'
  | 'bad_signature'
  | 'implausible_score';

export interface SubmissionInput {
  message: string;
  /** Detached ed25519 signature of the UTF-8 message, base58 OR base64 (standard or url-safe). */
  signature: string;
  /** Base58 address = public key. */
  wallet: string;
}

export type VerifyResult = { ok: true; data: ScoreMessageFields } | { ok: false; code: ScoreErrorCode };

export interface VerifyOptions {
  clock?: Clock;
  /** Level of the day, to bound the score. Unknown => default bound. */
  level?: ScoreLevel | null;
  config?: ScoreConfig;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Tiny base64 decoder (standard + url-safe, padding optional). Returns null if invalid. */
export function decodeBase64(input: string): Uint8Array | null {
  const s = input.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (s.length % 4 === 1 || !/^[A-Za-z0-9+/]*$/.test(s)) return null;
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < s.length; i++) {
    acc = (acc << 6) | B64.indexOf(s[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

/** Decodes a signature given as base58 or base64. Returns null unless it is exactly 64 bytes. */
export function decodeSignature(sig: string, cfg: ScoreConfig = SCORE_CONFIG): Uint8Array | null {
  if (typeof sig !== 'string' || sig.length === 0 || sig.length > cfg.limits.signature) return null;
  if (/^[1-9A-HJ-NP-Za-km-z]+$/.test(sig)) {
    try {
      const b = bs58.decode(sig);
      if (b.length === cfg.signatureBytes) return Uint8Array.from(b);
    } catch {
      /* fall through to base64 */
    }
  }
  const b64 = decodeBase64(sig);
  return b64 && b64.length === cfg.signatureBytes ? b64 : null;
}

/** Public key bytes of a base58 wallet address, or null. */
export function decodeWallet(wallet: string, cfg: ScoreConfig = SCORE_CONFIG): Uint8Array | null {
  if (typeof wallet !== 'string' || !isBase58Wallet(wallet)) return null;
  try {
    const b = bs58.decode(wallet);
    return b.length === cfg.wallet.bytes ? Uint8Array.from(b) : null;
  } catch {
    return null;
  }
}

/**
 * Full check of a submission (no storage involved):
 *  1. message parses exactly; 2. wallet in message == submitted wallet; 3. date == today (UTC);
 *  4. nacl.sign.detached.verify with the bs58-decoded public key; 5. score integer <= plausible max.
 * Nonce uniqueness and rate limits need storage: see handleScoreSubmission.
 */
export function verifyScoreSubmission(input: SubmissionInput, opts: VerifyOptions = {}): VerifyResult {
  const cfg = opts.config ?? SCORE_CONFIG;
  const clock = opts.clock ?? Date.now;
  if (!input || typeof input.message !== 'string' || typeof input.signature !== 'string' || typeof input.wallet !== 'string') {
    return { ok: false, code: 'bad_input' };
  }
  if (input.message.length > cfg.limits.message || input.wallet.length > cfg.limits.wallet) {
    return { ok: false, code: 'bad_input' };
  }
  const parsed = parseScoreMessage(input.message);
  const pub = decodeWallet(input.wallet, cfg);
  const sig = decodeSignature(input.signature, cfg);
  if (!parsed || !pub || !sig) return { ok: false, code: 'bad_input' };
  if (parsed.wallet !== input.wallet) return { ok: false, code: 'wallet_mismatch' };
  // Date du jour (UTC), ou celle de la veille pendant la courte tolérance après minuit (partie finie juste après 00:00 UTC).
  const now = clock();
  if (parsed.date !== utcDate(now) && parsed.date !== utcDate(now - cfg.dateGraceSec * 1000)) {
    return { ok: false, code: 'date_mismatch' };
  }

  let valid = false;
  try {
    valid = nacl.sign.detached.verify(new TextEncoder().encode(input.message), sig, pub);
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, code: 'bad_signature' };

  if (!Number.isInteger(parsed.score) || parsed.score < 0 || parsed.score > plausibleMaxScore(opts.level, cfg)) {
    return { ok: false, code: 'implausible_score' };
  }
  return { ok: true, data: parsed };
}
