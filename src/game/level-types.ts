/** Types du niveau du jour renvoyé par GET /api/daily-level (miroir de proxy/lib/level.ts). */
export type AlienType = 'rapide' | 'tank' | 'volant'
export type RobotId = 'generateur' | 'laser' | 'bouclier'

export interface TokenInfo {
  id: string
  symbol: string
  name: string
  image: string | null
  change24h: number | null
  volume24h: number | null
  marketCap: number | null
  categoryRank: number
}

export interface Wave {
  index: number
  token: TokenInfo
  alienType: AlienType
  hp: number
  count: number
}

export interface RobotBuff {
  robot: RobotId
  token: TokenInfo
  bonusPct: number
}

export interface DailyLevel {
  available: true
  stale: boolean
  date: string
  dataTimestamp: string | null
  generatedAt: string
  sol: { change24h: number | null; price: number | null }
  bearMarket: boolean
  waveIntervalS: number
  waves: Wave[]
  robotBuffs: RobotBuff[]
  boss: { token: TokenInfo; hp: number } | null
  attribution: { text: string; url: string }
  disclaimer: string
}

export type LevelResult = { kind: 'ok'; level: DailyLevel } | { kind: 'unavailable' } // proxy coupé ou pas de données : on propose l'Entraînement
