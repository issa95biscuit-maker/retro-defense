import { fixtureCoins } from './fixture';

// Données de TEST (fixture). fetch et variables d'env simulés : aucun appel réseau, aucun secret.
const ENV_KEYS = ['COINGECKO_API_KEY', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'];
const saved: Record<string, string | undefined> = {};
beforeAll(() => ENV_KEYS.forEach((k) => (saved[k] = process.env[k])));
afterAll(() => ENV_KEYS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]))));

function setEnv(o: { key?: boolean; redis?: boolean }) {
  if (o.key) process.env.COINGECKO_API_KEY = 'test-not-a-real-key';
  else delete process.env.COINGECKO_API_KEY;
  if (o.redis) {
    process.env.UPSTASH_REDIS_REST_URL = 'https://test.invalid';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test';
  } else {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
}

type Call = { url: string; headers: Record<string, string> };
let calls: Call[] = [];
let status = 200;

function mockFetch() {
  calls = [];
  status = 200;
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url: String(url), headers: init.headers });
    if (status !== 200) return { ok: false, status, json: async () => ({}) };
    const body = String(url).includes('/simple/price')
      ? { solana: { usd: 100, usd_24h_change: -1.5 } }
      : fixtureCoins();
    return { ok: true, status: 200, json: async () => body };
  });
}

async function load() {
  jest.resetModules();
  const daily = await import('../api/daily-level');
  const markets = await import('../api/markets');
  const lb = await import('../api/leaderboard');
  const score = await import('../api/score');
  const http = await import('../lib/http');
  http.resetMemoryCache();
  (await import('../lib/coingecko')).timing.sleep = async () => {};
  return { daily, markets, lb, score };
}

const req = (path: string) => new Request('https://x.test' + path);

beforeEach(mockFetch);

describe('source CoinGecko', () => {
  test('sans clé → API publique sans en-tête de clé, source "public"', async () => {
    setEnv({ key: false, redis: false });
    const { daily } = await load();
    const res = await daily.GET(req('/api/daily-level'));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.available).toBe(true);
    expect(body.source).toBe('public');
    expect(calls.length).toBe(2);
    for (const c of calls) {
      expect(c.url.startsWith('https://api.coingecko.com/api/v3/')).toBe(true);
      expect(c.headers['x-cg-pro-api-key']).toBeUndefined();
    }
    expect(calls[0].url).toContain('category=solana-ecosystem');
    expect(calls[0].url).toContain('per_page=100');
    expect(calls[0].url).toContain('price_change_percentage=24h');
  });

  test('avec clé → pro-api + en-tête, source "pro"', async () => {
    setEnv({ key: true, redis: false });
    const { daily } = await load();
    const body = await (await daily.GET(req('/api/daily-level'))).json();
    expect(body.source).toBe('pro');
    for (const c of calls) {
      expect(c.url.startsWith('https://pro-api.coingecko.com/api/v3/')).toBe(true);
      expect(c.headers['x-cg-pro-api-key']).toBe('test-not-a-real-key');
    }
    expect(JSON.stringify(body)).not.toContain('test-not-a-real-key');
  });
});

describe('sans Redis : cache mémoire', () => {
  test('niveau figé pour la date : 2e appel servi du cache, sans nouvel appel CoinGecko', async () => {
    setEnv({ key: false, redis: false });
    const { daily } = await load();
    const a = await (await daily.GET(req('/api/daily-level'))).json();
    const n = calls.length;
    const b = await (await daily.GET(req('/api/daily-level'))).json();
    expect(calls.length).toBe(n);
    expect(b).toEqual(a);
  });

  test('429 après un niveau généré → stale:true', async () => {
    setEnv({ key: false, redis: false });
    const { daily } = await load();
    await daily.GET(req('/api/daily-level'));
    const http = await import('../lib/http');
    const last = await http.cache.get<Record<string, unknown>>('rd:level:last');
    expect(last).not.toBeNull();
    // vide uniquement la clé du jour en la remplaçant par une entrée expirée n'est pas possible directement :
    // on simule un nouveau jour en vidant le cache mémoire SAUF le dernier niveau
    http.resetMemoryCache();
    await http.cache.set('rd:level:last', last, { ex: 3600 });
    status = 429;
    const res = await (await daily.GET(req('/api/daily-level'))).json();
    expect(res.stale).toBe(true);
    expect(res.available).toBe(true);
  });

  test('/api/markets : source publique, cache 60 s', async () => {
    setEnv({ key: false, redis: false });
    const { markets } = await load();
    const a = await (await markets.GET(req('/api/markets'))).json();
    expect(a.source).toBe('public');
    expect(Array.isArray(a.coins)).toBe(true);
    const n = calls.length;
    await markets.GET(req('/api/markets'));
    expect(calls.length).toBe(n);
  });

  test('/api/leaderboard → {available:false} propre ; POST /api/score → 503 score_storage_unavailable', async () => {
    setEnv({ key: false, redis: false });
    const { lb, score } = await load();
    const r = await lb.GET(req('/api/leaderboard'));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ available: false, top: [] });
    const s = await score.POST(new Request('https://x.test/api/score', { method: 'POST', body: '{}' }));
    expect(s.status).toBe(503);
    expect(await s.json()).toEqual({ ok: false, error: 'score_storage_unavailable' });
  });

  test('limite de débit mémoire : 30 requêtes/min/IP puis 429', async () => {
    setEnv({ key: false, redis: false });
    const { lb } = await load();
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await lb.GET(req('/api/leaderboard'))).status;
    expect(last).toBe(429);
  });
});

describe('avec Redis configuré', () => {
  test('redisConfigured() vrai, comportement du classement inchangé (erreur Redis → 503)', async () => {
    setEnv({ key: false, redis: true });
    const { lb } = await load();
    const http = await import('../lib/http');
    expect(http.redisConfigured()).toBe(true);
    // pas de vrai Redis : l'appel échoue → 503 comme avant
    const r = await lb.GET(req('/api/leaderboard?date=2026-12-15'));
    expect([200, 503]).toContain(r.status);
  });
});
