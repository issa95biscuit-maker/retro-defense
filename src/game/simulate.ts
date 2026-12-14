import { GAME_CONFIG } from './config'
import { createGame, placeRobot, robotAt, stepTicks } from './engine'
import type { GameConfig, GameState, LevelInput, RobotType } from './types'

/**
 * Simulation headless (sans interface) pour l'équilibrage : un joueur scripté ou aucune défense.
 * Utilisée par scripts/simulate.ts et par le test src/game/balance.test.ts.
 */
export type Strategy = 'none' | 'basic' | 'good'

export interface SimResult {
  status: GameState['status']
  seconds: number
  score: number
  kills: number
  robotsLost: number
  robots: Record<RobotType, number>
  energyLeft: number
}

const LANE_ORDER = [2, 1, 3, 0, 4]
const DECISION_TICKS = 15 // le joueur réfléchit 4 fois par seconde

function count(s: GameState, t: RobotType): number {
  let n = 0
  for (const r of s.robots) if (r.type === t) n++
  return n
}
function laneHas(s: GameState, lane: number, t: RobotType): boolean {
  return s.robots.some((r) => r.lane === lane && r.type === t)
}

/** Une action du joueur scripté (au plus une pose par décision). */
function decide(s: GameState, strat: Strategy, cfg: GameConfig): GameState {
  const tryPlace = (t: RobotType, lane: number, col: number): GameState | null => {
    if (robotAt(s, lane, col)) return null
    const r = placeRobot(s, t, lane, col, cfg)
    return r.ok ? r.state : null
  }
  const gens = count(s, 'generator')
  const lasers = count(s, 'laser')
  const shields = count(s, 'shield')
  const maxGens = strat === 'good' ? 4 : 2

  // 1) économie d'abord
  if (gens < Math.min(maxGens, 2) || (lasers >= 2 && gens < maxGens)) {
    for (let i = 0; i < cfg.grid.lanes; i++) {
      const lane = LANE_ORDER[(i + gens) % LANE_ORDER.length]
      const n = tryPlace('generator', lane, 0)
      if (n) return n
    }
  }
  // 2) un laser par couloir (centre d'abord), en colonne 1
  if (lasers < cfg.grid.lanes) {
    for (const lane of LANE_ORDER) {
      if (laneHas(s, lane, 'laser')) continue
      const n = tryPlace('laser', lane, 1)
      if (n) return n
      break // on attend l'énergie plutôt que d'acheter autre chose
    }
  }
  // 3) boucliers devant les lasers (colonne 4), 1 par couloir
  if (strat === 'good' && lasers >= cfg.grid.lanes && shields < cfg.grid.lanes) {
    for (const lane of LANE_ORDER) {
      if (!laneHas(s, lane, 'laser') || laneHas(s, lane, 'shield')) continue
      const n = tryPlace('shield', lane, 4)
      if (n) return n
      break
    }
  }
  // 4) surplus : 2e laser en colonne 2 dans les couloirs déjà équipés
  if (strat === 'good' && lasers >= cfg.grid.lanes && s.energy >= 100) {
    for (const lane of LANE_ORDER) {
      const n = tryPlace('laser', lane, 2)
      if (n) return n
    }
  }
  return s
}

export function simulate(
  level: LevelInput,
  strat: Strategy,
  seed = 1,
  cfg: GameConfig = GAME_CONFIG,
  maxSeconds = 900,
): SimResult {
  let s = createGame(level, seed, cfg)
  const maxTicks = maxSeconds * cfg.tickRate
  while (s.status === 'playing' && s.tick < maxTicks) {
    if (strat !== 'none') s = decide(s, strat, cfg)
    s = stepTicks(s, DECISION_TICKS, cfg).state
  }
  return {
    status: s.status,
    seconds: Math.round(s.tick / cfg.tickRate),
    score: s.score,
    kills: s.kills,
    robotsLost: s.robotsLost,
    robots: { generator: count(s, 'generator'), laser: count(s, 'laser'), shield: count(s, 'shield') },
    energyLeft: s.energy,
  }
}

/** Joue la stratégie jusqu'à `seconds` (ou la fin de partie) et renvoie l'état : sert aux images de la documentation. */
export function playUntil(
  level: LevelInput,
  strat: Strategy,
  seconds: number,
  seed = 1,
  cfg: GameConfig = GAME_CONFIG,
): GameState {
  let s = createGame(level, seed, cfg)
  const maxTicks = seconds * cfg.tickRate
  while (s.status === 'playing' && s.tick < maxTicks) {
    if (strat !== 'none') s = decide(s, strat, cfg)
    s = stepTicks(s, DECISION_TICKS, cfg).state
  }
  return s
}
