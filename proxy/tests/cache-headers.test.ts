import { dailyLevelHeaders, secondsUntilNextUtcMidnight, shortCacheHeaders } from '../lib/cacheHeaders';

describe('en-têtes de cache du niveau du jour', () => {
  test('secondes jusqu’au prochain 00:00 UTC', () => {
    expect(secondsUntilNextUtcMidnight(new Date('2026-12-14T00:00:00Z'))).toBe(86400);
    expect(secondsUntilNextUtcMidnight(new Date('2026-12-14T23:59:30Z'))).toBe(30);
    expect(secondsUntilNextUtcMidnight(new Date('2026-12-14T12:00:00Z'))).toBe(43200);
  });
  test('réponse fraîche : max-age=60 + CDN figé jusqu’à minuit UTC', () => {
    const h = dailyLevelHeaders(new Date('2026-12-14T12:00:00Z'));
    expect(h['cache-control']).toBe('public, max-age=60');
    expect(h['cdn-cache-control']).toBe('public, s-maxage=43200, stale-while-revalidate=300');
    expect(h['vercel-cdn-cache-control']).toBe(h['cdn-cache-control']);
  });
  test('réponse stale / indisponible : s-maxage=60 seulement', () => {
    const h = shortCacheHeaders();
    expect(h['cdn-cache-control']).toBe('public, s-maxage=60');
    expect(h['vercel-cdn-cache-control']).toBe('public, s-maxage=60');
  });
});
