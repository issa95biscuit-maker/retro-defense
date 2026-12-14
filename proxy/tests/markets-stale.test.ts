import { fixtureCoins } from './fixture';

let status = 200;
beforeEach(() => {
  status = 200;
  delete process.env.COINGECKO_API_KEY;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  (globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({
    ok: status === 200,
    status,
    headers: { get: () => null },
    json: async () => fixtureCoins(),
  }));
});

test('/api/markets : CoinGecko en 429 → dernière liste connue (stale:true), sinon 503 propre', async () => {
  jest.resetModules();
  (await import('../lib/coingecko')).timing.sleep = async () => {};
  const http = await import('../lib/http');
  http.resetMemoryCache();
  const { GET } = await import('../api/markets');
  const req = () => new Request('https://x.test/api/markets');

  status = 429;
  const none = await GET(req());
  expect(none.status).toBe(503);
  expect(await none.json()).toEqual({ ok: false, error: 'market_data_unavailable' });

  status = 200;
  const ok = await (await GET(req())).json();
  expect(ok.coins.length).toBeGreaterThan(0);
  expect(ok.stale).toBeUndefined();

  // expire le cache de 60 s mais pas la dernière liste connue
  await http.cache.set('rd:markets', null, { ex: 0 });
  status = 429;
  const res = await GET(req());
  const body = await res.json();
  expect(res.status).toBe(200);
  expect(body.stale).toBe(true);
  expect(body.coins.length).toBe(ok.coins.length);
});
