/**
 * En-têtes de cache CDN pour que tout le monde reçoive le même niveau du jour,
 * même sans Redis (le CDN de Vercel sert une seule réponse figée par jour UTC).
 */

/** Secondes restantes jusqu'au prochain 00:00 UTC (entre 1 et 86400). */
export function secondsUntilNextUtcMidnight(now: Date = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

/** Niveau du jour réussi et frais : figé par le CDN jusqu'au prochain 00:00 UTC. */
export function dailyLevelHeaders(now: Date = new Date()): Record<string, string> {
  const cdn = `public, s-maxage=${secondsUntilNextUtcMidnight(now)}, stale-while-revalidate=300`;
  return {
    'cache-control': 'public, max-age=60',
    'cdn-cache-control': cdn,
    'vercel-cdn-cache-control': cdn,
  };
}

/** Réponse périmée (stale) ou indisponible : courte durée seulement. */
export function shortCacheHeaders(): Record<string, string> {
  return {
    'cache-control': 'public, max-age=0, s-maxage=60',
    'cdn-cache-control': 'public, s-maxage=60',
    'vercel-cdn-cache-control': 'public, s-maxage=60',
  };
}
