import { fixtureCoins } from './fixture';

// fetch simulé : aucun appel réseau, aucun secret.
let status = 200;
beforeEach(() => {
  status = 200;
  delete process.env.COINGECKO_API_KEY;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
    if (status !== 200) return { ok: false, status, json: async () => ({}) };
    const body = String(url).includes('/simple/price') ? { solana: { usd: 100, usd_24h_change: 1 } } : fixtureCoins();
    return { ok: true, status: 200, json: async () => body };
  });
});

describe('en-têtes CDN des routes', () => {
  test('daily-level frais : CDN figé jusqu’à minuit UTC', async () => {
    jest.resetModules();
    const http = await import('../lib/http');
    http.resetMemoryCache();
    const { GET } = await import('../api/daily-level');
    const res = await GET(new Request('https://x.test/api/daily-level'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect(res.headers.get('vercel-cdn-cache-control')).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=300$/);
    expect(res.headers.get('cdn-cache-control')).toBe(res.headers.get('vercel-cdn-cache-control'));
  });

  test('daily-level indisponible : s-maxage=60', async () => {
    jest.resetModules();
    const http = await import('../lib/http');
    http.resetMemoryCache();
    status = 429;
    const { GET } = await import('../api/daily-level');
    const res = await GET(new Request('https://x.test/api/daily-level'));
    expect(await res.json()).toEqual({ available: false });
    expect(res.headers.get('vercel-cdn-cache-control')).toBe('public, s-maxage=60');
  });

  test('markets s-maxage=60, leaderboard no-store', async () => {
    jest.resetModules();
    const m = await import('../api/markets');
    const rm = await m.GET(new Request('https://x.test/api/markets'));
    expect(rm.headers.get('cache-control')).toContain('s-maxage=60');
    const lb = await import('../api/leaderboard');
    const rl = await lb.GET(new Request('https://x.test/api/leaderboard'));
    expect(rl.headers.get('cache-control')).toBe('no-store');
  });
});
