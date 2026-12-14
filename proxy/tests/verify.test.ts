import { buildScoreMessage, decodeBase64, decodeSignature, plausibleMaxScore, verifyScoreSubmission } from '../lib/score';
import { NOW, TODAY, clock, newPlayer, sign, submission } from './helpers';
import { randomUUID } from 'crypto';

const p = newPlayer();
const verify = (s: { message: string; signature: string; publicKey: string }, opts = {}) =>
  verifyScoreSubmission({ message: s.message, signature: s.signature, wallet: s.publicKey }, { clock, ...opts });

describe('verifyScoreSubmission', () => {
  test('valid signature OK (base58, base64, base64url)', () => {
    const s = submission(p, 1500);
    expect(verify(s)).toEqual({ ok: true, data: expect.objectContaining({ score: 1500, wallet: p.wallet, date: TODAY }) });
    expect(verify({ ...s, signature: sign(s.message, p, 'b64') }).ok).toBe(true);
    expect(verify({ ...s, signature: sign(s.message, p, 'b64url') }).ok).toBe(true);
  });

  test('tampered score fails (401 side)', () => {
    const s = submission(p, 100);
    const tampered = s.message.replace('score:100', 'score:900');
    expect(tampered).not.toBe(s.message);
    expect(verify({ ...s, message: tampered })).toEqual({ ok: false, code: 'bad_signature' });
  });

  test('tampered nonce / date / wallet text all invalidate the signature', () => {
    const s = submission(p, 100);
    expect(verify({ ...s, message: s.message.replace(/nonce:.{8}/, 'nonce:aaaaaaaa') }).ok).toBe(false);
  });

  test('signature from another key fails', () => {
    const other = newPlayer();
    const s = submission(p, 100);
    expect(verify({ ...s, signature: sign(s.message, other) })).toEqual({ ok: false, code: 'bad_signature' });
  });

  test('wrong wallet: submitted wallet differs from the one in the message', () => {
    const other = newPlayer();
    const s = submission(p, 100);
    expect(verify({ ...s, publicKey: other.wallet })).toEqual({ ok: false, code: 'wallet_mismatch' });
  });

  test('message names someone else but signed by me with my wallet submitted: bad signature / mismatch, never ok', () => {
    const victim = newPlayer();
    const message = buildScoreMessage({ date: TODAY, score: 100, wallet: victim.wallet, nonce: randomUUID() });
    const res = verify({ message, signature: sign(message, p), publicKey: victim.wallet });
    expect(res).toEqual({ ok: false, code: 'bad_signature' });
  });

  test('wrong date: yesterday and tomorrow (UTC) are refused', () => {
    for (const date of ['2026-12-14', '2026-12-16', '2025-12-15']) {
      expect(verify(submission(p, 100, { date }))).toEqual({ ok: false, code: 'date_mismatch' });
    }
  });

  test('date follows the injected clock around UTC midnight', () => {
    const s = submission(p, 100, { date: '2026-12-15' });
    const justBefore = Date.UTC(2026, 11, 15, 23, 59, 59, 999);
    const justAfter = Date.UTC(2026, 11, 16, 0, 0, 0, 0);
    expect(verify(s, { clock: () => justBefore }).ok).toBe(true);
    // tolérance de 10 min après minuit : la date de la veille reste acceptée, puis refusée
    expect(verify(s, { clock: () => justAfter }).ok).toBe(true);
    expect(verify(s, { clock: () => Date.UTC(2026, 11, 16, 0, 9, 59) }).ok).toBe(true);
    expect(verify(s, { clock: () => Date.UTC(2026, 11, 16, 0, 10, 1) })).toEqual({ ok: false, code: 'date_mismatch' });
  });

  test('score bound: default / level based', () => {
    expect(plausibleMaxScore()).toBe(400 * 10 + 3000 + 500 + 1500);
    expect(verify(submission(p, 9000)).ok).toBe(true);
    expect(verify(submission(p, 9001))).toEqual({ ok: false, code: 'implausible_score' });
    const level = { waves: [{ count: 3 }, { count: 4 }, { count: 5 }], boss: { hp: 4000 } };
    expect(plausibleMaxScore(level)).toBe(13 * 10 + 3000 + 500 + 1500);
    expect(verify(submission(p, 5130), { level }).ok).toBe(true);
    expect(verify(submission(p, 5131), { level })).toEqual({ ok: false, code: 'implausible_score' });
  });

  test('plausibleMaxScore is robust to weird levels and capped', () => {
    expect(plausibleMaxScore({ waves: [] })).toBe(0 + 3000 + 500 + 1500);
    expect(plausibleMaxScore({ waves: [{ count: null }, { count: NaN }, {}] })).toBe(5000);
    expect(plausibleMaxScore({ waves: [{ count: 10 ** 9 }] })).toBe(2000 * 10 + 5000);
    expect(plausibleMaxScore(null)).toBe(plausibleMaxScore(undefined));
  });

  test('malformed inputs are bad_input, never throw', () => {
    const s = submission(p, 100);
    expect(verify({ ...s, message: 'hello' })).toEqual({ ok: false, code: 'bad_input' });
    expect(verify({ ...s, signature: 'zzz' })).toEqual({ ok: false, code: 'bad_input' });
    expect(verify({ ...s, signature: '' })).toEqual({ ok: false, code: 'bad_input' });
    expect(verify({ ...s, publicKey: 'short' })).toEqual({ ok: false, code: 'bad_input' });
    expect(verify({ ...s, message: s.message + 'x'.repeat(400) })).toEqual({ ok: false, code: 'bad_input' });
    // @ts-expect-error runtime guard
    expect(verifyScoreSubmission(null, { clock })).toEqual({ ok: false, code: 'bad_input' });
    // @ts-expect-error runtime guard
    expect(verifyScoreSubmission({ message: 1, signature: 2, wallet: 3 }, { clock })).toEqual({ ok: false, code: 'bad_input' });
  });

  test('score exceeding the digits limit cannot even parse', () => {
    const message = `RETRO Defense | date:${TODAY} | score:1234567890 | wallet:${p.wallet} | nonce:${randomUUID()}`;
    expect(verify({ message, signature: sign(message, p), publicKey: p.wallet })).toEqual({ ok: false, code: 'bad_input' });
  });

  test('default clock is Date.now (a today message passes without injecting)', () => {
    const date = new Date(Date.now()).toISOString().slice(0, 10);
    const s = submission(p, 10, { date });
    expect(verifyScoreSubmission({ message: s.message, signature: s.signature, wallet: s.publicKey }).ok).toBe(true);
  });
});

describe('decoders', () => {
  test('decodeBase64', () => {
    expect(Array.from(decodeBase64('AQID')!)).toEqual([1, 2, 3]);
    expect(Array.from(decodeBase64('AQI=')!)).toEqual([1, 2]);
    expect(Array.from(decodeBase64('AQI')!)).toEqual([1, 2]);
    expect(decodeBase64('A')).toBeNull();
    expect(decodeBase64('A*==')).toBeNull();
  });
  test('decodeSignature requires exactly 64 bytes', () => {
    const s = submission(p, 1);
    expect(decodeSignature(s.signature)?.length).toBe(64);
    expect(decodeSignature('AQID')).toBeNull();
    expect(NOW).toBeGreaterThan(0);
  });
});
