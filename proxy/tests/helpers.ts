import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { randomUUID } from 'crypto';
import { buildScoreMessage } from '../lib/score';

/** Fixed "now": 2026-12-15 12:00:00 UTC. */
export const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
export const TODAY = '2026-12-15';
export const clock = () => NOW;

export interface Player {
  kp: nacl.SignKeyPair;
  wallet: string;
}

export function newPlayer(): Player {
  const kp = nacl.sign.keyPair();
  return { kp, wallet: bs58.encode(kp.publicKey) };
}

export function sign(message: string, p: Player, enc: 'b58' | 'b64' | 'b64url' = 'b58'): string {
  const sig = nacl.sign.detached(new TextEncoder().encode(message), p.kp.secretKey);
  if (enc === 'b58') return bs58.encode(sig);
  const b64 = Buffer.from(sig).toString('base64');
  return enc === 'b64' ? b64 : b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function submission(p: Player, score: number, over: { date?: string; nonce?: string } = {}) {
  const message = buildScoreMessage({
    date: over.date ?? TODAY,
    score,
    wallet: p.wallet,
    nonce: over.nonce ?? randomUUID(),
  });
  return { message, signature: sign(message, p), publicKey: p.wallet };
}
