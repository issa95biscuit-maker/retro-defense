import { randomUUID } from 'crypto';
import { Redis } from '@upstash/redis';
import {
  SCORE_CONFIG,
  UpstashLike,
  createMemoryStore,
  createUpstashStore,
  handleScoreSubmission,
  ScoreStore,
} from '../lib/score';
import { NOW, TODAY, clock, newPlayer, sign, submission } from './helpers';

const post = (body: unknown, store: ScoreStore, opts = {}) => handleScoreSubmission(body, store, clock, opts);
const lb = SCORE_CONFIG.keys.leaderboard(TODAY);

describe('handleScoreSubmission', () => {
  test('valid submission => 200 and stored', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const r = await post(submission(p, 700), store);
    expect(r).toEqual({ status: 200, json: { ok: true, date: TODAY, score: 700, best: 700, improved: true } });
    expect(await store.zscore(lb, p.wallet)).toBe(700);
  });

  test('accepts base64 signatures and the "wallet" alias', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const s = submission(p, 50);
    const r = await post({ message: s.message, signature: sign(s.message, p, 'b64'), wallet: p.wallet }, store);
    expect(r.status).toBe(200);
  });

  test('tampered score => 401', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const s = submission(p, 100);
    const r = await post({ ...s, message: s.message.replace('score:100', 'score:900') }, store);
    expect(r.status).toBe(401);
    expect(r.json).toEqual({ ok: false, error: 'bad_signature', message: 'Signature invalide.' });
    expect(await store.zscore(lb, p.wallet)).toBeNull();
  });

  test('wrong wallet => 400', async () => {
    const store = createMemoryStore(clock);
    const s = submission(newPlayer(), 100);
    const r = await post({ ...s, publicKey: newPlayer().wallet }, store);
    expect(r.status).toBe(400);
  });

  test('wrong date => 400', async () => {
    const store = createMemoryStore(clock);
    const r = await post(submission(newPlayer(), 100, { date: '2026-12-14' }), store);
    expect(r.status).toBe(400);
    expect(r.json.error).toBe('date_mismatch');
  });

  test('implausible score => 422, nothing stored, nonce not consumed', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const nonce = randomUUID();
    const r = await post(submission(p, 99_999, { nonce }), store);
    expect(r.status).toBe(422);
    expect(await store.zscore(lb, p.wallet)).toBeNull();
    expect((await post(submission(p, 100, { nonce }), store)).status).toBe(200);
  });

  test('level of the day bounds the score (getLevel is called with the message date)', async () => {
    const store = createMemoryStore(clock);
    const level = { waves: [{ count: 2 }] };
    const seen: string[] = [];
    const getLevel = async (d: string) => (seen.push(d), level);
    const p = newPlayer();
    expect((await post(submission(p, 2 * 10 + 5000 + 1), store, { getLevel })).status).toBe(422);
    expect((await post(submission(p, 2 * 10 + 5000), store, { getLevel })).status).toBe(200);
    expect(seen).toEqual([TODAY, TODAY]);
  });

  test('nonce replay => 409 (same body twice)', async () => {
    const store = createMemoryStore(clock);
    const s = submission(newPlayer(), 300);
    expect((await post(s, store)).status).toBe(200);
    const again = await post(s, store);
    expect(again.status).toBe(409);
    expect(again.json.error).toBe('nonce_reused');
  });

  test('a replay does not count toward the daily quota', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const s = submission(p, 1);
    await post(s, store);
    for (let i = 0; i < 20; i++) expect((await post(s, store)).status).toBe(409);
    for (let i = 0; i < 9; i++) expect((await post(submission(p, 2 + i), store)).status).toBe(200);
    expect((await post(submission(p, 50), store)).status).toBe(429);
  });

  test('11th submission of the day => 429; the 10 first are OK', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    for (let i = 1; i <= 10; i++) expect((await post(submission(p, i * 10), store)).status).toBe(200);
    const r = await post(submission(p, 5000), store);
    expect(r.status).toBe(429);
    expect(r.json.error).toBe('too_many_submissions');
    expect(await store.zscore(lb, p.wallet)).toBe(100); // the 11th did not count
    // another wallet is not affected
    expect((await post(submission(newPlayer(), 10), store)).status).toBe(200);
  });

  test('quota resets the next UTC day', async () => {
    const store = createMemoryStore(() => NOW);
    const p = newPlayer();
    for (let i = 0; i < 10; i++) await post(submission(p, 10), store);
    expect((await post(submission(p, 10), store)).status).toBe(429);
    const tomorrow = () => Date.UTC(2026, 11, 16, 8, 0, 0);
    const r = await handleScoreSubmission(submission(p, 10, { date: '2026-12-16' }), store, tomorrow);
    expect(r.status).toBe(200);
  });

  test('best score per wallet keeps the max (ZADD GT)', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    expect((await post(submission(p, 100), store)).json).toMatchObject({ best: 100, improved: true });
    expect((await post(submission(p, 300), store)).json).toMatchObject({ best: 300, improved: true });
    expect((await post(submission(p, 200), store)).json).toMatchObject({ best: 300, improved: false, score: 200 });
    expect(await store.zscore(lb, p.wallet)).toBe(300);
    const q = newPlayer();
    await post(submission(q, 500), store);
    const top = await store.zrevrangeWithScores(lb, 0, 49);
    expect(top).toEqual([
      { member: q.wallet, score: 500 },
      { member: p.wallet, score: 300 },
    ]);
  });

  test('keys and TTLs: rd:nonce (2 days), rd:subs:{date}:{wallet}, rd:lb:{date}', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const nonce = randomUUID();
    await post(submission(p, 10, { nonce }), store);
    expect(store.ttlSec.get('rd:nonce:' + nonce)).toBe(172800);
    expect(store.ttlSec.has(`rd:subs:${TODAY}:${p.wallet}`)).toBe(true);
    expect(store.ttlSec.has('rd:lb:' + TODAY)).toBe(true);
    expect(store.commands).toEqual([
      'SET NX EX rd:nonce:' + nonce,
      `INCR rd:subs:${TODAY}:${p.wallet}`,
      `EXPIRE rd:subs:${TODAY}:${p.wallet}`,
      'ZADD GT rd:lb:' + TODAY,
      'EXPIRE rd:lb:' + TODAY,
    ]);
  });

  test('nonce expires after its TTL in the memory store', async () => {
    let t = NOW;
    const store = createMemoryStore(() => t);
    expect(await store.setIfAbsent('k', '1', 10)).toBe(true);
    expect(await store.setIfAbsent('k', '1', 10)).toBe(false);
    t += 11_000;
    expect(await store.setIfAbsent('k', '1', 10)).toBe(true);
  });

  test('a refused request consumes neither nonce nor quota; retry with a valid signature works', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const nonce = randomUUID();
    const good = submission(p, 100, { nonce });
    const forged = { ...good, signature: sign(good.message, newPlayer()) };
    for (let i = 0; i < 15; i++) expect((await post(forged, store)).status).toBe(401);
    expect(store.commands).toEqual([]);
    expect((await post(good, store)).status).toBe(200);
  });

  test('bad bodies => 400, never throw', async () => {
    const store = createMemoryStore(clock);
    const p = newPlayer();
    const s = submission(p, 10);
    for (const body of [null, undefined, 'x', 42, [], {}, { message: s.message }, { ...s, signature: 1 }, { ...s, publicKey: null }, { ...s, message: {} }]) {
      const r = await post(body, store);
      expect(r.status).toBe(400);
      expect(r.json).toEqual({ ok: false, error: 'bad_input', message: 'Requête invalide.' });
    }
  });

  test('storage failure => 503 with no internal detail', async () => {
    const boom: ScoreStore = {
      ...createMemoryStore(clock),
      setIfAbsent: async () => {
        throw new Error('ECONNREFUSED redis://secret-host:6379 token=abc');
      },
    };
    const r = await post(submission(newPlayer(), 10), boom);
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.json)).not.toMatch(/ECONNREFUSED|secret|token|redis/i);
  });

  test('error payloads only expose ok / error / message', async () => {
    const store = createMemoryStore(clock);
    const r = await post(submission(newPlayer(), 100, { date: '2020-01-01' }), store);
    expect(Object.keys(r.json).sort()).toEqual(['error', 'message', 'ok']);
  });
});

describe('Upstash adapter (fake client, no network, no credentials)', () => {
  function fake() {
    const calls: unknown[][] = [];
    const seen = new Set<string>();
    const zs = new Map<string, Map<string, number>>();
    const ctr = new Map<string, number>();
    const client: UpstashLike = {
      async set(key, value, opts) {
        calls.push(['set', key, value, opts]);
        if (opts.nx && seen.has(key)) return null;
        seen.add(key);
        return 'OK';
      },
      async incr(key) {
        calls.push(['incr', key]);
        ctr.set(key, (ctr.get(key) ?? 0) + 1);
        return ctr.get(key)!;
      },
      async expire(key, s) {
        calls.push(['expire', key, s]);
        return 1;
      },
      async zadd(key, opts, sm) {
        calls.push(['zadd', key, opts, sm]);
        const z = zs.get(key) ?? new Map<string, number>();
        const prev = z.get(sm.member);
        if (prev === undefined || sm.score > prev) z.set(sm.member, sm.score);
        zs.set(key, z);
        return 1;
      },
      async zscore(key, member) {
        return zs.get(key)?.get(member) ?? null;
      },
      async zrange(key, start, stop, opts) {
        calls.push(['zrange', key, start, stop, opts]);
        const sorted = [...(zs.get(key) ?? new Map()).entries()].sort((a, b) => b[1] - a[1]);
        return sorted.slice(start, stop + 1).flat();
      },
    };
    return { client, calls };
  }

  test('uses the @upstash/redis method shapes', async () => {
    const { client, calls } = fake();
    const store = createUpstashStore(client);
    expect(await store.setIfAbsent('rd:nonce:x', '1', 172800)).toBe(true);
    expect(await store.setIfAbsent('rd:nonce:x', '1', 172800)).toBe(false);
    expect(calls[0]).toEqual(['set', 'rd:nonce:x', '1', { nx: true, ex: 172800 }]);
    expect(await store.incr('rd:subs:d:w')).toBe(1);
    await store.expire('rd:subs:d:w', 5);
    await store.zaddGt('rd:lb:d', 10, 'w');
    expect(calls).toContainEqual(['zadd', 'rd:lb:d', { gt: true }, { score: 10, member: 'w' }]);
    expect(await store.zscore('rd:lb:d', 'w')).toBe(10);
    expect(await store.zscore('rd:lb:d', 'nobody')).toBeNull();
    await store.zaddGt('rd:lb:d', 30, 'v');
    expect(await store.zrevrangeWithScores('rd:lb:d', 0, 49)).toEqual([
      { member: 'v', score: 30 },
      { member: 'w', score: 10 },
    ]);
    expect(calls).toContainEqual(['zrange', 'rd:lb:d', 0, 49, { rev: true, withScores: true }]);
  });

  test('full flow through the adapter (replay + quota + best)', async () => {
    const { client } = fake();
    const store = createUpstashStore(client);
    const p = newPlayer();
    const s = submission(p, 400);
    expect((await post(s, store)).status).toBe(200);
    expect((await post(s, store)).status).toBe(409);
    expect((await post(submission(p, 100), store)).json).toMatchObject({ best: 400, improved: false });
  });

  test('the real @upstash/redis client type is accepted (compile-time check, no network)', () => {
    // Constructing the client does not open a connection; nothing is sent.
    const real = new Redis({ url: 'https://example.invalid', token: 'not-a-real-token' });
    const store = createUpstashStore(real);
    expect(typeof store.setIfAbsent).toBe('function');
    const typed: UpstashLike = real; // direct assignment: the real client satisfies the adapter interface
    expect(typed).toBeDefined();
  });
});
