import { addCockpitPoints } from './engine'
import { randomStep, toSeed } from './rng'
import { GameState } from './types'

/**
 * RETRO Defense - first-person Cockpit mode (LOGIC ONLY, rendering is done later with Skia).
 *
 * - 15 s session, fixed step (60 ticks/s) like the engine.
 * - Aliens come from the horizon: depth z goes from 1 (far) to 0 (on the screen).
 *   Displayed size = baseSize / (z + 0.2) (see alienSize).
 * - Tap an alien: it is destroyed, +30 cockpit points. An alien reaching z = 0: -10 energy
 *   (accumulated in state.energyPenalty, also emitted as a 'breach' event).
 * - Fixed-size object pool: state.pool never grows, slots are reused (state.pool[i].active).
 *
 * PERFORMANCE NOTE: unlike the grid engine, the cockpit functions MUTATE the state in place and
 * allocate nothing per frame unless an event happens (the 60 fps Skia loop must not clone state).
 * The state is still plain JSON: JSON.parse(JSON.stringify(state)) continues identically.
 *
 * Screen coordinates are NORMALIZED: x in [0,1] left to right, y in [0,1] top to bottom.
 * Sizes are expressed in units of screen HEIGHT (so a size of 0.1 = 10 % of the height); x distances
 * are converted with the aspect ratio (width / height) when hit-testing.
 */

export interface CockpitConfig {
  tickRate: number
  durationSec: number
  /** Number of alien slots in the pool (fixed). */
  poolSize: number
  /** size = baseSize / (z + depthOffset), in screen heights. */
  baseSize: number
  depthOffset: number
  /** Cockpit points per alien hit. */
  hitPoints: number
  /** Energy lost per alien reaching z = 0. */
  breachPenalty: number
  /** Hit circle radius = max(size / 2 * hitRadiusScale, minHitRadius). */
  hitRadiusScale: number
  minHitRadius: number
  defaultAspect: number
  /** y of the horizon on screen. */
  horizonY: number
  /** Projection toward the center: screen offset = world offset * (1 - z * convergence). */
  convergence: number
  /** z at spawn. */
  zStart: number
  spawn: {
    intervalSec: number
    /** +/- fraction randomization of the interval. */
    jitter: number
    firstSpawnDelaySec: number
    /** wx is uniform in [-wxRange, +wxRange] (fraction of screen width from center). */
    wxRange: number
    /** wy (offset from the horizon, screen heights) is uniform in [wyMin, wyMax]. */
    wyMin: number
    wyMax: number
  }
  /** Approach speed in z units per second. */
  zSpeed: { base: number; jitter: number }
  /** Level-driven difficulty: spawn rate x (1 + perWave * waves + bossBonus), capped. */
  intensity: { perWave: number; bossBonus: number; max: number; speedShare: number }
  mothership: {
    spawnAtSec: number
    hp: number
    sizeScale: number
    speedScale: number
    wx: number
    wy: number
    /** Cockpit points per tap on the mothership (also counted in bossHits). */
    hitPoints: number
    /** Extra points when it is destroyed. */
    killBonus: number
  }
  epsilon: number
}

export const COCKPIT_CONFIG: CockpitConfig = {
  tickRate: 60,
  durationSec: 15,
  poolSize: 24,
  baseSize: 0.09,
  depthOffset: 0.2,
  hitPoints: 30,
  breachPenalty: 10,
  hitRadiusScale: 1.25,
  minHitRadius: 0.04,
  defaultAspect: 16 / 9,
  horizonY: 0.45,
  convergence: 0.85,
  zStart: 1,
  spawn: { intervalSec: 0.8, jitter: 0.3, firstSpawnDelaySec: 0.4, wxRange: 0.42, wyMin: -0.2, wyMax: 0.25 },
  zSpeed: { base: 0.22, jitter: 0.2 },
  intensity: { perWave: 0.04, bossBonus: 0.25, max: 2, speedShare: 0.5 },
  mothership: {
    spawnAtSec: 1.5,
    hp: 6,
    sizeScale: 2,
    speedScale: 0.45,
    wx: 0,
    wy: 0.05,
    hitPoints: 30,
    killBonus: 150,
  },
  epsilon: 1e-9,
}

export type CockpitAlienKind = 'drone' | 'mothership'

export interface CockpitAlien {
  active: boolean
  kind: CockpitAlienKind
  /** World lateral offset from the screen center (fraction of width at z = 0). */
  wx: number
  /** World vertical offset from the horizon (screen heights at z = 0). */
  wy: number
  /** Depth: 1 far, 0 on the screen. */
  z: number
  /** z units per second. */
  speed: number
  hp: number
}

export interface CockpitState {
  version: 1
  tick: number
  durationTicks: number
  /** Fixed-step accumulator in (ms * tickRate); one tick = 1000 units. */
  accumulator: number
  over: boolean
  rngState: number
  aspect: number
  /** Spawn interval already scaled by the level intensity, in ticks. */
  spawnIntervalTicks: number
  zSpeedMultiplier: number
  nextSpawnTick: number
  withMothership: boolean
  mothershipSpawned: boolean
  spawned: number
  pool: CockpitAlien[]
  points: number
  hits: number
  misses: number
  bossHits: number
  energyPenalty: number
}

export interface CockpitResult {
  points: number
  hits: number
  misses: number
  energyPenalty: number
  bossHits: number
}

export type CockpitEvent =
  | { type: 'hit'; slot: number; points: number; x: number; y: number }
  | { type: 'miss'; x: number; y: number }
  | { type: 'bossHit'; slot: number; points: number; hpLeft: number }
  | { type: 'mothershipDown'; slot: number; points: number }
  | { type: 'breach'; slot: number; penalty: number }
  | { type: 'end'; result: CockpitResult }

export interface CockpitOptions {
  /** The level drives the difficulty (more waves / boss => more and faster aliens). */
  level?: { waves?: number | { length: number } | null; boss?: boolean | object | null } | null
  /** Boss fight: a Rug Mothership slot appears (taps remove its HP). */
  mothership?: boolean
  /** Screen width / height, for hit-testing. */
  aspect?: number
  durationSec?: number
}

const MS_PER_SECOND = 1000
const EMPTY: readonly CockpitEvent[] = Object.freeze([]) as readonly CockpitEvent[]
const HALF = 0.5
const CENTER_X = 0.5

// ------------------------------------------------------------------ pure helpers

/** On-screen size (screen heights) of an alien at depth z. size = baseSize / (z + 0.2). */
export function alienSize(z: number, kind: CockpitAlienKind = 'drone', cfg: CockpitConfig = COCKPIT_CONFIG): number {
  const scale = kind === 'mothership' ? cfg.mothership.sizeScale : 1
  return (cfg.baseSize * scale) / (Math.max(z, 0) + cfg.depthOffset)
}

export function projectX(a: CockpitAlien, cfg: CockpitConfig = COCKPIT_CONFIG): number {
  return CENTER_X + a.wx * (1 - a.z * cfg.convergence)
}

export function projectY(a: CockpitAlien, cfg: CockpitConfig = COCKPIT_CONFIG): number {
  return cfg.horizonY + a.wy * (1 - a.z * cfg.convergence)
}

/** Difficulty multiplier from the level: 1 = nominal. */
export function cockpitIntensity(level: CockpitOptions['level'], cfg: CockpitConfig = COCKPIT_CONFIG): number {
  if (!level) return 1
  const w = level.waves
  const waves = typeof w === 'number' ? w : w && typeof w === 'object' ? w.length : 0
  const raw = 1 + Math.max(waves, 0) * cfg.intensity.perWave + (level.boss ? cfg.intensity.bossBonus : 0)
  return Math.min(raw, cfg.intensity.max)
}

export function activeCount(state: CockpitState): number {
  let n = 0
  for (const a of state.pool) if (a.active) n++
  return n
}

// ------------------------------------------------------------------ lifecycle

export function createCockpit(
  seed: number,
  opts: CockpitOptions = {},
  cfg: CockpitConfig = COCKPIT_CONFIG,
): CockpitState {
  const m = cockpitIntensity(opts.level, cfg)
  const pool: CockpitAlien[] = []
  for (let i = 0; i < cfg.poolSize; i++) {
    pool.push({ active: false, kind: 'drone', wx: 0, wy: 0, z: cfg.zStart, speed: 0, hp: 0 })
  }
  const durationSec = opts.durationSec && opts.durationSec > 0 ? opts.durationSec : cfg.durationSec
  return {
    version: 1,
    tick: 0,
    durationTicks: Math.round(durationSec * cfg.tickRate),
    accumulator: 0,
    over: false,
    rngState: toSeed(seed),
    aspect: opts.aspect && opts.aspect > 0 ? opts.aspect : cfg.defaultAspect,
    spawnIntervalTicks: Math.max(Math.round((cfg.spawn.intervalSec * cfg.tickRate) / m), 1),
    zSpeedMultiplier: 1 + (m - 1) * cfg.intensity.speedShare,
    nextSpawnTick: Math.round(cfg.spawn.firstSpawnDelaySec * cfg.tickRate),
    withMothership: !!opts.mothership,
    mothershipSpawned: false,
    spawned: 0,
    pool,
    points: 0,
    hits: 0,
    misses: 0,
    bossHits: 0,
    energyPenalty: 0,
  }
}

/** Dernières secondes affichées en gros (« 3 », « 2 », « 1 ») à la fin d'une session Cockpit. */
export const COCKPIT_COUNTDOWN_SEC = 3

/**
 * Chiffre du compte à rebours final à partir du temps restant en dixièmes de seconde :
 * 3, 2 ou 1 pendant les 3 dernières secondes, null avant, à 0 et si la session est finie.
 * Purement visuel : ne lit ni ne modifie l'état du Cockpit.
 */
export function cockpitCountdown(leftTenths: number, over = false): number | null {
  if (over || !Number.isFinite(leftTenths) || leftTenths <= 0) return null
  const sec = Math.ceil(leftTenths / 10)
  return sec <= COCKPIT_COUNTDOWN_SEC ? sec : null
}

/**
 * Mise en pause automatique du Cockpit quand l'appli passe en arrière-plan (AppState !== 'active').
 * Ne met jamais en pause une session déjà terminée et ne reprend jamais toute seule au retour :
 * le joueur appuie sur « Reprendre ». Sans effet sur le score.
 */
export function cockpitPauseOnAppState(appState: string, paused: boolean, over: boolean): boolean {
  if (over) return false
  return appState !== 'active' ? true : paused
}

/** Bascule pause / reprise du Cockpit (bouton ⏸ ou Retour Android). Sans effet une fois terminé. */
export function cockpitTogglePause(paused: boolean, over: boolean): boolean {
  if (over) return false
  return !paused
}

export function isCockpitOver(state: CockpitState): boolean {
  return state.over
}

export function cockpitResult(state: CockpitState): CockpitResult {
  return {
    points: state.points,
    hits: state.hits,
    misses: state.misses,
    energyPenalty: state.energyPenalty,
    bossHits: state.bossHits,
  }
}

function freeSlot(state: CockpitState): CockpitAlien | null {
  for (const a of state.pool) if (!a.active) return a
  return null
}

function spawnInto(state: CockpitState, slot: CockpitAlien, kind: CockpitAlienKind, cfg: CockpitConfig): void {
  const sp = cfg.spawn
  slot.active = true
  slot.kind = kind
  slot.z = cfg.zStart
  if (kind === 'mothership') {
    slot.wx = cfg.mothership.wx
    slot.wy = cfg.mothership.wy
    slot.speed = cfg.zSpeed.base * state.zSpeedMultiplier * cfg.mothership.speedScale
    slot.hp = cfg.mothership.hp
  } else {
    slot.wx = (randomStep(state) * 2 - 1) * sp.wxRange
    slot.wy = sp.wyMin + randomStep(state) * (sp.wyMax - sp.wyMin)
    slot.speed = cfg.zSpeed.base * state.zSpeedMultiplier * (1 + (randomStep(state) * 2 - 1) * cfg.zSpeed.jitter)
    slot.hp = 1
  }
  state.spawned += 1
}

/**
 * Advances the session by dtMs of real time (fixed 1/60 s ticks). MUTATES state.
 * Returns the events of this step (a shared empty array when there is none).
 */
export function stepCockpit(
  state: CockpitState,
  dtMs: number,
  cfg: CockpitConfig = COCKPIT_CONFIG,
): readonly CockpitEvent[] {
  if (state.over || !(dtMs > 0) || !Number.isFinite(dtMs)) return EMPTY
  let events: CockpitEvent[] | null = null
  state.accumulator += dtMs * cfg.tickRate
  while (state.accumulator >= MS_PER_SECOND && !state.over) {
    state.accumulator -= MS_PER_SECOND
    state.tick += 1

    // spawns (the pool never grows: no free slot => the spawn waits)
    if (
      state.withMothership &&
      !state.mothershipSpawned &&
      state.tick >= Math.round(cfg.mothership.spawnAtSec * cfg.tickRate)
    ) {
      const slot = freeSlot(state)
      if (slot) {
        spawnInto(state, slot, 'mothership', cfg)
        state.mothershipSpawned = true
      }
    }
    if (state.tick >= state.nextSpawnTick) {
      const slot = freeSlot(state)
      if (slot) {
        spawnInto(state, slot, 'drone', cfg)
        const jitter = 1 + (randomStep(state) * 2 - 1) * cfg.spawn.jitter
        state.nextSpawnTick = state.tick + Math.max(Math.round(state.spawnIntervalTicks * jitter), 1)
      }
    }

    // approach
    for (let i = 0; i < state.pool.length; i++) {
      const a = state.pool[i]
      if (!a.active) continue
      a.z -= a.speed / cfg.tickRate
      if (a.z <= cfg.epsilon) {
        a.active = false
        a.z = 0
        state.energyPenalty += cfg.breachPenalty
        ;(events ??= []).push({ type: 'breach', slot: i, penalty: cfg.breachPenalty })
      }
    }

    if (state.tick >= state.durationTicks) {
      state.over = true
      state.accumulator = 0
      ;(events ??= []).push({ type: 'end', result: cockpitResult(state) })
    }
  }
  return events ?? EMPTY
}

/**
 * Tap at normalized screen coords. MUTATES state. Hits the NEAREST alien (smallest z) whose hit circle
 * contains the tap, otherwise counts a miss. A tap after the end of the session is ignored.
 */
export function tapCockpit(
  state: CockpitState,
  x: number,
  y: number,
  cfg: CockpitConfig = COCKPIT_CONFIG,
): readonly CockpitEvent[] {
  if (state.over || !Number.isFinite(x) || !Number.isFinite(y)) return EMPTY
  let best = -1
  let bestZ = Infinity
  for (let i = 0; i < state.pool.length; i++) {
    const a = state.pool[i]
    if (!a.active) continue
    const dx = (x - projectX(a, cfg)) * state.aspect
    const dy = y - projectY(a, cfg)
    const r = Math.max(alienSize(a.z, a.kind, cfg) * HALF * cfg.hitRadiusScale, cfg.minHitRadius)
    if (dx * dx + dy * dy <= r * r && a.z < bestZ) {
      best = i
      bestZ = a.z
    }
  }
  if (best < 0) {
    state.misses += 1
    return [{ type: 'miss', x, y }]
  }
  const a = state.pool[best]
  if (a.kind === 'mothership') {
    a.hp -= 1
    state.bossHits += 1
    state.points += cfg.mothership.hitPoints
    const out: CockpitEvent[] = [
      { type: 'bossHit', slot: best, points: cfg.mothership.hitPoints, hpLeft: Math.max(a.hp, 0) },
    ]
    if (a.hp <= 0) {
      a.active = false
      state.points += cfg.mothership.killBonus
      out.push({ type: 'mothershipDown', slot: best, points: cfg.mothership.killBonus })
    }
    state.hits += 1
    return out
  }
  a.active = false
  state.hits += 1
  state.points += cfg.hitPoints
  return [{ type: 'hit', slot: best, points: cfg.hitPoints, x, y }]
}

/**
 * Back to the grid: adds the cockpit points to the game (score) and removes the energy lost
 * (never below 0). Returns the new GameState (the engine is immutable).
 */
export function applyCockpitResult(game: GameState, result: CockpitResult): GameState {
  const withPoints = addCockpitPoints(game, result.points)
  const energy = Math.max(withPoints.energy - Math.max(result.energyPenalty, 0), 0)
  return { ...withPoints, energy, score: withPoints.score - (withPoints.energy - energy) }
}
