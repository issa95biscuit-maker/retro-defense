import type { DailyLevel, LevelResult } from '@/src/game/level-types'

/** Seule variable côté appli. Aucune clé : le proxy détient les secrets. */
export const PROXY_URL = (process.env.EXPO_PUBLIC_PROXY_URL ?? '').replace(/\/+$/, '')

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

/** Ne lève jamais : si le proxy est coupé, renvoie « unavailable » (l'appli propose l'Entraînement). */
export async function fetchDailyLevel(): Promise<LevelResult> {
  try {
    const body = (await getJson('/api/daily-level')) as Partial<DailyLevel> | { available: false }
    if (body && body.available === true && Array.isArray((body as DailyLevel).waves)) {
      return { kind: 'ok', level: body as DailyLevel }
    }
    return { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  }
}

export { fmtPct, fmtUsd } from '@/src/game/format'
