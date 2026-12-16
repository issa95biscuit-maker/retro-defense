/**
 * RETRO Defense - engine types (J2).
 * Everything in GameState is plain JSON (no classes, no closures, no undefined, no NaN/Infinity)
 * so it survives JSON.parse(JSON.stringify(state)) unchanged.
 */

export type RobotType = 'generator' | 'laser' | 'shield'
/** Alien types that can appear in a level wave. */
export type SpawnAlienType = 'fast' | 'tank' | 'flyer'
/** All alien types, including the boss "Rug Mothership". */
export type AlienType = SpawnAlienType | 'boss'
export type GameStatus = 'playing' | 'victory' | 'defeat'

// ---------------------------------------------------------------- level input

/** A bonus in percent. null / undefined = unknown ("n/d") => treated as 0 %. */
export type BonusPct = number | null | undefined

export interface LevelAlienGroupInput {
  /** 'fast' | 'tank' | 'flyer' (aliases 'rapide' / 'volant' are accepted). */
  type: string
  /** HP of each alien of the group. Missing / null => base HP of the type. */
  hp?: number | null
  count: number
}

export interface LevelInput {
  waves: { aliens: LevelAlienGroupInput[] }[]
  /** Seconds between wave starts. Default config.waves.defaultIntervalSec (25). */
  waveIntervalSec?: number | null
  /** Percent bonuses: generator energy, laser damage, shield HP. */
  robotBonuses?: { generator?: BonusPct; laser?: BonusPct; shield?: BonusPct } | null
  /** Rug Mothership. Appears during the final wave. */
  boss?: { hp?: number | null } | null
  /** Free metadata (e.g. '2026-12-15'). */
  date?: string | null
  name?: string | null
}

/** Level after normalization (defaults filled, values clamped). Stored in the state. */
export interface NormalizedLevel {
  name: string
  date: string | null
  waves: { aliens: { type: SpawnAlienType; hp: number; count: number }[] }[]
  waveIntervalSec: number
  robotBonuses: Record<RobotType, number>
  boss: { hp: number } | null
}

// ---------------------------------------------------------------- config

export interface RobotConfig {
  cost: number
  hp: number
  /** Placement cooldown (per robot type). */
  cooldownSec: number
}

export interface AlienConfig {
  baseHp: number
  /**
   * Speed in "raw" units (Fast 1.6, Tank 0.7, Flyer 1.2).
   * Real speed in cells per second = speed * config.speedScale.
   */
  speed: number
  /** Damage per second dealt to the robot the alien is chewing. */
  chewDps: number
  /** Flyer: hops over the FIRST shield it meets. */
  hopsFirstShield: boolean
}

export interface GameConfig {
  grid: { lanes: number; cols: number }
  /** Fixed simulation rate. */
  tickRate: number
  /** Allowed speed multipliers. */
  speedOptions: number[]
  /** Float tolerance when checking hp <= 0. */
  epsilon: number
  energy: { start: number; amount: number; intervalSec: number }
  robots: {
    generator: RobotConfig & { energyAmount: number; intervalSec: number }
    laser: RobotConfig & { damagePerSec: number }
    shield: RobotConfig
  }
  /** Recycle refund = floor(cost * ratio). */
  recycleRefundRatio: number
  aliens: Record<AlienType, AlienConfig>
  /** cells/s per raw speed unit (see AlienConfig.speed). */
  speedScale: number
  /** An alien touches (and chews) a robot when 0 <= alien.x - robotCenterX <= contactDistance (cells). */
  contactDistance: number
  /** Aliens spawn at x = grid.cols + spawnOffset (just outside the grid, right side). */
  spawnOffset: number
  waves: {
    defaultIntervalSec: number
    /** Delay between tick 0 and the first wave. */
    firstWaveDelaySec: number
    /** The aliens of a wave are spread over (interval * this fraction). */
    spawnSpreadFraction: number
    /** The boss spawns this long after the start of the final wave. */
    bossSpawnDelaySec: number
    /** Robot bonuses are clamped to [0, maxBonusPct]. */
    maxBonusPct: number
    maxCountPerGroup: number
    /** Cap for a Tank group (difficulty curve: no wall of tanks). */
    maxTanksPerGroup: number
    maxHpPerAlien: number
  }
  /** Lasers only shoot aliens already inside the grid (x <= grid.cols). */
  laserRequiresAlienOnGrid: boolean
  score: { killPoints: number; victoryBonus: number }
}

// ---------------------------------------------------------------- state

export interface Robot {
  id: number
  type: RobotType
  lane: number
  col: number
  hp: number
  maxHp: number
  /** Generator: tick of next energy production. Unused (0) for others. */
  nextActionTick: number
}

export interface Alien {
  id: number
  type: AlienType
  lane: number
  /** Center x in cells. Cell c spans [c, c+1[, robot center = c + 0.5. Alien walks toward x < 0. */
  x: number
  hp: number
  maxHp: number
  /** Flyer: id of the shield it is currently flying over. */
  skippedShieldId: number | null
  /** Flyer: true once its one free hop has been used up. */
  skipDone: boolean
}

export interface PendingSpawn {
  atTick: number
  type: AlienType
  hp: number
}

export interface GameState {
  version: 1
  level: NormalizedLevel
  tick: number
  /** Fixed-step accumulator, in (ms * tickRate); one tick = 1000 units. */
  accumulator: number
  speed: number
  paused: boolean
  status: GameStatus
  /** mulberry32 state (uint32). */
  rngState: number
  energy: number
  nextEnergyTick: number
  /** Tick until which placing each robot type is on cooldown. */
  cooldownUntil: Record<RobotType, number>
  robots: Robot[]
  aliens: Alien[]
  pending: PendingSpawn[]
  nextId: number
  wavesStarted: number
  nextWaveTick: number
  kills: number
  robotsLost: number
  /** Points added by the cockpit mode (added externally with addCockpitPoints). */
  cockpitPoints: number
  /** kills*10 + energy + 500 if victory + cockpitPoints. */
  score: number
}

// ---------------------------------------------------------------- events

export type GameEvent =
  | { type: 'placed'; tick: number; robot: RobotType; lane: number; col: number }
  | { type: 'recycled'; tick: number; robot: RobotType; lane: number; col: number; refund: number }
  | { type: 'killed'; tick: number; alien: AlienType; lane: number; x: number; boss: boolean }
  | { type: 'robotDestroyed'; tick: number; robot: RobotType; lane: number; col: number }
  /** Un générateur vient de produire de l'énergie (retour visuel uniquement). */
  | { type: 'produced'; tick: number; lane: number; col: number; amount: number }
  | { type: 'waveStart'; tick: number; wave: number; totalWaves: number }
  | { type: 'bossSpawned'; tick: number; lane: number }
  | { type: 'victory'; tick: number; score: number }
  | { type: 'defeat'; tick: number; score: number }

export interface StepResult {
  state: GameState
  events: GameEvent[]
}

export type ActionFailure =
  'ended' | 'paused' | 'invalidType' | 'invalidCell' | 'occupied' | 'empty' | 'cooldown' | 'energy'

export interface ActionResult extends StepResult {
  ok: boolean
  reason: ActionFailure | null
}
