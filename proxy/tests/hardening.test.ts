import { fixtureCoins } from './fixture';

// fetch et env simulés : aucun appel réseau, aucun secret.
let calls: string[] = [];
let script: Array<{ status: number; body?: unknown; retryAfter?: string } | 'throw'> = [];

function mockFetch() {
  calls = [];
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
    calls.push(String(url));
    const step = script.length > 1 ? script.shift()! : script[0];
    if (step === 'throw') throw new Error('network');
    const ok = step.status >= 200 && step.status < 300;
    return {
      ok,
      status: step.status,
      headers: { get: (h: string) => (h.toLowerCase() === 'retry-after' ? step.retryAfter ?? null : null) },
      json: async () => step.body ?? {},
    };
  });
}

beforeEach(() => {
  delete process.env.COINGECKO_API_KEY;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.ALLOWED_ORIGIN;
  mockFetch();
});

async function loadCg() {
  jest.resetModules();
  const cg = await import('../lib/coingecko');
  const waits: number[] = [];
  cg.timing.sleep = async (ms: number) => {
    waits.push(ms);
  };
  return { cg, waits };
}

describe('CoinGecko : retry / backoff', () => {
  test('429 puis 200 → 2 appels, attente 400 ms', async () => {
    const { cg, waits } = await loadCg();
    script = [{ status: 429 }, { status: 200, body: fixtureCoins() }];
    const coins = await cg.fetchMarkets();
    expect(coins.length).toBeGreaterThan(0);
    expect(calls.length).toBe(2);
    expect(waits).toEqual([400]);
  });

  test('5xx répété → 3 tentatives (backoff 400 puis 1200) puis erreur propre', async () => {
    const { cg, waits } = await loadCg();
    script = [{ status: 503 }];
    await expect(cg.fetchMarkets()).rejects.toMatchObject({ message: 'upstream_503' });
    expect(calls.length).toBe(3);
    expect(waits).toEqual([400, 1200]);
  });

  test('erreur réseau → nouvelle tentative', async () => {
    const { cg } = await loadCg();
    script = ['throw', { status: 200, body: fixtureCoins() }];
    expect((await cg.fetchMarkets()).length).toBeGreaterThan(0);
    expect(calls.length).toBe(2);
  });

  test('404 / 400 : pas de nouvelle tentative', async () => {
    const { cg } = await loadCg();
    script = [{ status: 404 }];
    await expect(cg.fetchMarkets()).rejects.toMatchObject({ message: 'upstream_404' });
    expect(calls.length).toBe(1);
  });

  test('Retry-After court respecté, plafonné à 1,5 s', async () => {
    const { cg, waits } = await loadCg();
    script = [{ status: 429, retryAfter: '1' }, { status: 429, retryAfter: '120' }, { status: 200, body: fixtureCoins() }];
    await cg.fetchMarkets();
    expect(waits).toEqual([1000, 1500]);
  });

  test('budget de temps : plus de nouvelle tentative au-delà', async () => {
    const { cg, waits } = await loadCg();
    let t = 0;
    cg.timing.now = () => (t += 4000); // chaque lecture d'horloge avance de 4 s
    script = [{ status: 503 }];
    await expect(cg.fetchMarkets()).rejects.toBeDefined();
    expect(calls.length).toBe(1);
    expect(waits).toEqual([]);
  });

  test('l’erreur ne contient jamais la clé ni l’URL', async () => {
    process.env.COINGECKO_API_KEY = 'test-not-a-real-key';
    const { cg } = await loadCg();
    script = [{ status: 500 }];
    try {
      await cg.fetchMarkets();
    } catch (e) {
      expect(String((e as Error).message)).not.toContain('test-not-a-real-key');
      expect(String((e as Error).message)).not.toContain('http');
    }
  });
});

describe('données absentes = null, jamais 0', () => {
  test('cleanMarkets écarte les éléments sans id, garde les champs manquants absents', async () => {
    const { cg } = await loadCg();
    const out = cg.cleanMarkets([{ id: 'a', symbol: 'a', name: 'A' }, null, 3, { symbol: 'x' }, { id: '' }]);
    expect(out.map((c) => c.id)).toEqual(['a']);
    expect(cg.cleanMarkets('nope')).toEqual([]);
  });

  test('SOL sans variation → null (pas 0)', async () => {
    const { cg } = await loadCg();
    script = [{ status: 200, body: { solana: { usd: 50 } } }];
    expect(await cg.fetchSol()).toEqual({ price: 50, change24h: null });
    script = [{ status: 200, body: null }];
    expect(await cg.fetchSol()).toEqual({ price: null, change24h: null });
  });
});

describe('niveau du jour', () => {
  test('aucune vague exploitable → indisponible, rien de figé', async () => {
    const { cg } = await loadCg();
    void cg;
    const http = await import('../lib/http');
    http.resetMemoryCache();
    const { GET } = await import('../api/daily-level');
    script = [{ status: 200, body: [{ id: 'x', symbol: 'x', name: 'X', total_volume: null, price_change_percentage_24h: null }] }];
    const res = await GET(new Request('https://x.test/api/daily-level'));
    expect(await res.json()).toEqual({ available: false });
    expect(await http.cache.get('rd:level:' + new Date().toISOString().slice(0, 10))).toBeNull();
    expect(res.headers.get('cdn-cache-control')).toBe('public, s-maxage=60');
  });
});

describe('/api/health', () => {
  test('sans secret : version, source, redis non', async () => {
    jest.resetModules();
    process.env.COINGECKO_API_KEY = 'test-not-a-real-key';
    process.env.VERCEL_GIT_COMMIT_SHA = 'abcdef1234567890';
    const { GET } = await import('../api/health');
    const res = await GET(new Request('https://x.test/api/health'));
    const body = await res.json();
    const raw = JSON.stringify(body);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, commit: 'abcdef1', upstream: { source: 'pro' }, redis: false });
    expect(typeof body.version).toBe('string');
    expect(raw).not.toContain('test-not-a-real-key');
    expect(res.headers.get('cache-control')).toBe('no-store');
    delete process.env.VERCEL_GIT_COMMIT_SHA;
  });
});

describe('en-têtes de sécurité, CORS, erreurs', () => {
  test('en-têtes de sécurité sur succès et erreur ; erreurs en {ok:false,error}', async () => {
    jest.resetModules();
    const { json, fail } = await import('../lib/http');
    const req = new Request('https://x.test/');
    for (const res of [json(req, { a: 1 }), fail(req, 400, 'bad_input')]) {
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('DENY');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    }
    expect(await fail(req, 400, 'bad_input').json()).toEqual({ ok: false, error: 'bad_input' });
  });

  test('CORS : GET lisible par un navigateur ; POST seulement pour ALLOWED_ORIGIN', async () => {
    jest.resetModules();
    let http = await import('../lib/http');
    const withOrigin = (o: string, method = 'GET') => new Request('https://x.test/', { method, headers: { origin: o } });
    expect(http.json(withOrigin('https://a.test'), {}).headers.get('access-control-allow-origin')).toBe('https://a.test');
    expect(http.preflight(withOrigin('https://a.test', 'OPTIONS')).headers.get('access-control-allow-origin')).toBe(
      'https://a.test',
    );
    expect(http.json(withOrigin('https://a.test', 'POST'), {}).headers.get('access-control-allow-origin')).toBeNull();
    process.env.ALLOWED_ORIGIN = 'https://a.test';
    jest.resetModules();
    http = await import('../lib/http');
    expect(http.json(withOrigin('https://a.test', 'POST'), {}).headers.get('access-control-allow-origin')).toBe(
      'https://a.test',
    );
    expect(http.json(withOrigin('https://evil.test', 'POST'), {}).headers.get('access-control-allow-origin')).toBeNull();
    const pf = http.preflight(withOrigin('https://a.test', 'OPTIONS'));
    expect(pf.status).toBe(204);
    expect(pf.headers.get('access-control-allow-methods')).toContain('POST');
  });
});

describe('limite de débit mémoire par route', () => {
  test('score : 8 / min / IP puis 429 avec Retry-After ; les autres routes ont leur propre compteur', async () => {
    jest.resetModules();
    const { rateLimit, resetMemoryCache } = await import('../lib/http');
    resetMemoryCache();
    const req = new Request('https://x.test/', { headers: { 'x-real-ip': '203.0.113.9' } });
    let last: Response | null = null;
    for (let i = 0; i < 9; i++) last = await rateLimit(req, { name: 'score', limit: 8 });
    expect(last?.status).toBe(429);
    expect(last?.headers.get('retry-after')).toBe('60');
    expect(await rateLimit(req, { name: 'default' })).toBeNull();
  });
});

describe('POST /api/score : garde-fous', () => {
  async function post(init: RequestInit) {
    jest.resetModules();
    process.env.UPSTASH_REDIS_REST_URL = 'https://test.invalid';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test';
    jest.doMock('../lib/http', () => ({
      ...jest.requireActual('../lib/http'),
      rateLimit: async () => null,
      redis: () => ({}),
    }));
    const { POST } = await import('../api/score');
    return POST(new Request('https://x.test/api/score', { method: 'POST', ...init }));
  }
  afterEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    jest.dontMock('../lib/http');
  });

  test('Content-Length trop grand → 413', async () => {
    const res = await post({ body: '{}', headers: { 'content-type': 'application/json', 'content-length': '999999' } });
    expect(res.status).toBe(413);
  });
  test('type de contenu étranger → 415', async () => {
    const res = await post({ body: '{}', headers: { 'content-type': 'application/xml' } });
    expect(res.status).toBe(415);
  });
  test('JSON invalide → 400, tableau / texte → 400 ; OPTIONS → 204', async () => {
    expect((await post({ body: '{nope', headers: { 'content-type': 'application/json' } })).status).toBe(400);
    expect((await post({ body: '[1,2]', headers: { 'content-type': 'application/json' } })).status).toBe(400);
    const { OPTIONS } = await import('../api/score');
    expect(OPTIONS(new Request('https://x.test/api/score', { method: 'OPTIONS' })).status).toBe(204);
  });
});

describe('logs sans données personnelles', () => {
  test('sanitize : supprime signature / message / nonce / clés, tronque les wallets', async () => {
    const { sanitize, shortWallet } = await import('../lib/log');
    const out = sanitize({
      signature: 'sig',
      message: 'RETRO Defense | ...',
      nonce: 'n',
      apiKey: 'k',
      token: 't',
      clientIp: '1.2.3.4',
      wallet: '6yfNatoCP8zrAhfLh3KxWhdnGpZjC9o3uJzP4FVZheWh',
      publicKey: 'H48NBfXmtGMPtstYQEvJgP9pfHAKWUJBjvh7z8irdWSD',
      status: 200,
      route: 'score',
      obj: { a: 1 },
    });
    expect(out).toEqual({ wallet: '6yfN…', publicKey: 'H48N…', status: 200, route: 'score' });
    expect(shortWallet(undefined)).toBe('n/d');
    expect(JSON.stringify(out)).not.toContain('6yfNatoCP8zr');
  });
});
