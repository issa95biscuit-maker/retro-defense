import { GAME_CONFIG } from './config'
import { AlienType, GameConfig, LevelInput, NormalizedLevel, RobotType, SpawnAlienType } from './types'

const ALIAS: Record<string, SpawnAlienType> = {
  fast: 'fast',
  rapide: 'fast',
  tank: 'tank',
  flyer: 'flyer',
  flying: 'flyer',
  volant: 'flyer',
}

const ROBOT_TYPES: RobotType[] = ['generator', 'laser', 'shield']

function finite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n)
}

/**
 * Fills defaults and clamps a level input. Idempotent (a NormalizedLevel is a valid LevelInput).
 * Unknown alien types are dropped, null / absent values ("n/d") fall back to defaults (bonus = 0).
 * A level always has at least one wave.
 */
export function normalizeLevel(input: LevelInput, cfg: GameConfig = GAME_CONFIG): NormalizedLevel {
  const waves = (Array.isArray(input.waves) ? input.waves : []).map((w) => {
    const aliens: NormalizedLevel['waves'][number]['aliens'] = []
    for (const g of Array.isArray(w?.aliens) ? w.aliens : []) {
      const type = ALIAS[String(g?.type).toLowerCase()]
      if (!type) continue
      const cap = type === 'tank' ? cfg.waves.maxTanksPerGroup : cfg.waves.maxCountPerGroup
      const count = finite(g.count) ? Math.min(Math.max(Math.floor(g.count), 0), cap) : 0
      if (count === 0) continue
      const base = cfg.aliens[type].baseHp
      const hp = finite(g.hp) && g.hp > 0 ? Math.min(Math.round(g.hp), cfg.waves.maxHpPerAlien) : base
      aliens.push({ type, hp, count })
    }
    return { aliens }
  })
  if (waves.length === 0) waves.push({ aliens: [] })

  const robotBonuses = { generator: 0, laser: 0, shield: 0 } as Record<RobotType, number>
  for (const r of ROBOT_TYPES) {
    const v = input.robotBonuses?.[r]
    robotBonuses[r] = finite(v) ? Math.min(Math.max(v, 0), cfg.waves.maxBonusPct) : 0
  }

  const interval = input.waveIntervalSec
  const boss = input.boss
    ? {
        hp:
          finite(input.boss.hp) && input.boss.hp > 0
            ? Math.min(Math.round(input.boss.hp), cfg.waves.maxHpPerAlien)
            : cfg.aliens.boss.baseHp,
      }
    : null

  return {
    name: typeof input.name === 'string' && input.name ? input.name : 'Niveau du jour',
    date: typeof input.date === 'string' ? input.date : null,
    waves,
    waveIntervalSec: finite(interval) && interval > 0 ? interval : cfg.waves.defaultIntervalSec,
    robotBonuses,
    boss,
  }
}

/** Built-in training level (also used when the proxy is down: "données indisponibles"). No boss, no bonus. */
export const TRAINING_LEVEL: LevelInput = {
  name: 'Entraînement',
  date: null,
  waveIntervalSec: 25,
  robotBonuses: {},
  waves: [
    { aliens: [{ type: 'fast', hp: 100, count: 3 }] },
    { aliens: [{ type: 'fast', hp: 100, count: 4 }] },
    {
      aliens: [
        { type: 'fast', hp: 100, count: 3 },
        { type: 'tank', hp: 300, count: 1 },
      ],
    },
    {
      aliens: [
        { type: 'flyer', hp: 120, count: 2 },
        { type: 'fast', hp: 100, count: 3 },
      ],
    },
    {
      aliens: [
        { type: 'tank', hp: 300, count: 2 },
        { type: 'flyer', hp: 120, count: 2 },
        { type: 'fast', hp: 100, count: 3 },
      ],
    },
  ],
}

export function isBossType(t: AlienType): boolean {
  return t === 'boss'
}
