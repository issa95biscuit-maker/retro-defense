import { generateLevel, type MarketCoin } from '../../proxy/lib/level'
import type { DailyLevel } from '@/src/game/level-types'

/**
 * Repli web si le proxy est injoignable depuis le navigateur (CORS, réseau).
 * Même générateur pur que le proxy, API CoinGecko publique sans clé.
 * Une valeur absente reste null (« n/d »), jamais 0.
 */
const MARKETS =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h'
const SOL = 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true'

async function getJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error('http_' + res.status)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function cleanMarkets(raw: unknown): MarketCoin[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (c): c is MarketCoin => typeof c === 'object' && c !== null && typeof (c as { id?: unknown }).id === 'string',
  )
}

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Ne lève jamais. null si CoinGecko est injoignable ou sans vague jouable. */
export async function fetchDailyLevelFromPublicMarkets(): Promise<DailyLevel | null> {
  try {
    const [marketsRaw, solRaw] = await Promise.all([getJson(MARKETS), getJson(SOL)])
    const coins = cleanMarkets(marketsRaw)
    const solObj = (solRaw as { solana?: { usd?: unknown; usd_24h_change?: unknown } } | null)?.solana ?? {}
    const level = generateLevel(
      coins,
      { price: finite(solObj.usd), change24h: finite(solObj.usd_24h_change) },
      new Date(),
    )
    if (!level.waves.length) return null
    return level as unknown as DailyLevel
  } catch {
    return null
  }
}
