import {
  GAME_CONFIG,
  GameConfig,
  GameEvent,
  GameState,
  LevelInput,
  RobotType,
  createGame,
  placeRobot,
  stepTicks,
} from './index'

/** Config in which no wave ever starts: lets tests build a scenario by hand. */
export const QUIET: GameConfig = {
  ...GAME_CONFIG,
  waves: { ...GAME_CONFIG.waves, firstWaveDelaySec: 1_000_000 },
}

export const EMPTY_LEVEL: LevelInput = { waves: [{ aliens: [] }] }

export function quietGame(level: LevelInput = EMPTY_LEVEL, seed = 1): GameState {
  return createGame(level, seed, QUIET)
}

/** Places a robot ignoring energy / cooldown (sets them to "plenty" first) and keeps energy unchanged. */
export function put(
  s: GameState,
  type: RobotType,
  lane: number,
  col: number,
  cfg: GameConfig = GAME_CONFIG,
): GameState {
  const energy = s.energy
  const prepared: GameState = { ...s, energy: 10_000, cooldownUntil: { generator: 0, laser: 0, shield: 0 } }
  const res = placeRobot(prepared, type, lane, col, cfg)
  if (!res.ok) throw new Error('put failed: ' + res.reason)
  return { ...res.state, energy, cooldownUntil: s.cooldownUntil }
}

export function run(
  s: GameState,
  ticks: number,
  cfg: GameConfig = GAME_CONFIG,
): { state: GameState; events: GameEvent[] } {
  return stepTicks(s, ticks, cfg)
}

export function ofType<T extends GameEvent['type']>(events: GameEvent[], t: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e) => e.type === t) as Extract<GameEvent, { type: T }>[]
}

export const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
