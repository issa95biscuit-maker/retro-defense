import { loadCachedLevel, saveCachedLevel } from '@/src/api/levelCache'
import { fetchDailyLevelFromPublicMarkets } from '@/src/api/dailyFromPublic'
import type { DailyLevel, LevelResult } from '@/src/game/level-types'

/** Seule variable côté appli. Aucune clé : le proxy détient les secrets. */
export const DEFAULT_PROXY_URL = 'https://retro-defense-proxy.vercel.app'
export const PROXY_URL = (process.env.EXPO_PUBLIC_PROXY_URL || DEFAULT_PROXY_URL).replace(/\/+$/, '')

async function getJson(path: string, timeoutMs = 8000): Promise<unknown> {
  if (!PROXY_URL) throw new Error('no_proxy')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${PROXY_URL}${path}`, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`http_${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Ne lève jamais. Niveau frais : gardé sur le téléphone. Proxy coupé ou sans données : niveau déjà reçu
 * aujourd'hui (ou celui d'hier, marqué « Données d'hier ») ; sinon « unavailable » (l'appli propose l'Entraînement).
 */
export async function fetchDailyLevel(): Promise<LevelResult> {
  try {
    const body = (await getJson('/api/daily-level')) as Partial<DailyLevel> | { available: false }
    if (
      body &&
      body.available === true &&
      Array.isArray((body as DailyLevel).waves) &&
      (body as DailyLevel).waves.length > 0
    ) {
      const level = body as DailyLevel
      await saveCachedLevel(level)
      return { kind: 'ok', level }
    }
  } catch {
    // proxy injoignable : on tente le cache ci-dessous
  }
  const cached = await loadCachedLevel(utcToday())
  if (cached) return { kind: 'ok', level: cached }
  // Navigateur : le proxy de production n'envoie pas encore d'en-tête CORS.
  // Repli : mêmes règles de génération, API CoinGecko publique (CORS *), sans clé.
  if (typeof document !== 'undefined') {
    const generated = await fetchDailyLevelFromPublicMarkets()
    if (generated) {
      await saveCachedLevel(generated)
      return { kind: 'ok', level: generated }
    }
  }
  return { kind: 'unavailable' }
}

export interface LeaderboardRow {
  rank: number
  wallet: string
  score: number
}
export type LeaderboardResult = { kind: 'ok'; date: string; top: LeaderboardRow[] } | { kind: 'unavailable' }

/** Top 50 du jour (GET /api/leaderboard?date=). Ne lève jamais. */
export async function fetchLeaderboard(date: string): Promise<LeaderboardResult> {
  try {
    const body = (await getJson('/api/leaderboard?date=' + encodeURIComponent(date))) as {
      date?: unknown
      top?: unknown
    }
    if (!body || !Array.isArray(body.top)) return { kind: 'unavailable' }
    const top: LeaderboardRow[] = []
    for (const r of body.top as Partial<LeaderboardRow>[]) {
      if (typeof r?.wallet !== 'string' || typeof r?.score !== 'number' || !Number.isFinite(r.score)) continue
      top.push({ rank: typeof r.rank === 'number' ? r.rank : top.length + 1, wallet: r.wallet, score: r.score })
    }
    return { kind: 'ok', date: typeof body.date === 'string' ? body.date : date, top }
  } catch {
    return { kind: 'unavailable' }
  }
}

/** Date du jour UTC (AAAA-MM-JJ), comme le proxy. */
export function utcToday(): string {
  return new Date().toISOString().slice(0, 10)
}

export { fmtPct, fmtUsd } from '@/src/game/format'
