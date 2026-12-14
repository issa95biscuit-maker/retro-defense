import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { randomUUID } from 'crypto';

// Faux client Redis en mémoire (aucune connexion réseau, aucune clé).
const kv = new Map<string, unknown>();
const z = new Map<string, Map<string, number>>();
const fakeRedis = {
  get: async (k: string) => kv.get(k) ?? null,
  set: async (k: string, v: unknown, o?: { nx?: boolean }) => {
    if (o?.nx && kv.has(k)) return null;
    kv.set(k, v);
    return 'OK';
  },
  incr: async (k: string) => {
    const n = Number(kv.get(k) ?? 0) + 1;
    kv.set(k, n);
    return n;
  },
  expire: async () => 1,
  zadd: async (k: string, _o: unknown, sm: { score: number; member: string }) => {
    const m = z.get(k) ?? new Map<string, number>();
    const prev = m.get(sm.member);
    if (prev === undefined || sm.score > prev) m.set(sm.member, sm.score);
    z.set(k, m);
    return 1;
  },
  zscore: async (k: string, member: string) => z.get(k)?.get(member) ?? null,
  zrange: async () => [],
};
jest.mock('../lib/http', () => {
  const actual = jest.requireActual('../lib/http');
  return { ...actual, redis: () => fakeRedis, rateLimit: async () => null, redisConfigured: () => true, cache: { get: async (k: string) => (await fakeRedis.get(k)), set: async () => 'OK' } };
});

import { POST } from '../api/score';
import { buildScoreMessage } from '../lib/score';

const today = new Date().toISOString().slice(0, 10);
const kp = nacl.sign.keyPair();
const wallet = bs58.encode(kp.publicKey);
function body(score: number, nonce = randomUUID()) {
  const message = buildScoreMessage({ date: today, score, wallet, nonce });
  const signature = bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey));
  return { message, signature, publicKey: wallet };
}
const req = (b: unknown, raw?: string) =>
  new Request('https://x.test/api/score', { method: 'POST', body: raw ?? JSON.stringify(b) });

describe('POST /api/score (route)', () => {
  test('score valide → 200, meilleur score gardé, nonce rejoué → 409', async () => {
    kv.set(`rd:level:${today}`, { waves: [{ count: 5 }], boss: { hp: 4000 } });
    const b = body(300);
    const res = await POST(req(b));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, score: 300, best: 300, improved: true });
    expect((await POST(req(b))).status).toBe(409);
    const lower = await POST(req(body(100)));
    expect(await lower.json()).toMatchObject({ best: 300, improved: false });
  });
  test('score impossible pour le niveau du jour → 422', async () => {
    kv.set(`rd:level:${today}`, { waves: [{ count: 1 }] });
    expect((await POST(req(body(1_000_000)))).status).toBe(422);
  });
  test('JSON invalide → 400, corps trop gros → 413, GET → 405', async () => {
    expect((await POST(req(null, '{nope'))).status).toBe(400);
    expect((await POST(req(null, 'x'.repeat(5000)))).status).toBe(413);
    const { GET } = await import('../api/score');
    expect(GET(new Request('https://x.test/api/score')).status).toBe(405);
  });
  test('signature invalide → 401', async () => {
    const b = body(50);
    expect((await POST(req({ ...b, signature: bs58.encode(new Uint8Array(64).fill(1)) }))).status).toBe(401);
  });
});
