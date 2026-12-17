import { GAME_CONFIG } from './config'
import { normalizeLevel } from './levels'
import { nextRandom, toSeed } from './rng'
import {
  ActionFailure,
  ActionResult,
  Alien,
  AlienType,
  GameConfig,
  GameEvent,
  GameState,
  LevelInput,
  Robot,
  RobotType,
  StepResult,
} from './types'

/**
 * RETRO Defense engine: pure functions over a plain-JSON GameState.
 * Every exported function returns a NEW state (the input is never mutated), so
 * JSON.parse(JSON.stringify(state)) can be fed back at any time and continues identically.
 *
 * Time: step(state, dtMs) converts real milliseconds (x state.speed) into fixed ticks of
 * 1/config.tickRate s. The accumulator is kept in ms*tickRate units (1 tick = MS_PER_SECOND units),
 * so whole-millisecond frame times are exact. The caller should clamp dtMs (e.g. <= 250 ms) after a
 * background / resume.
 */

const MS_PER_SECOND = 1000
const ROBOT_TYPES: RobotType[] = ['generator', 'laser', 'shield']
const CENTER = 0.5 // robot / alien center inside a cell

// ------------------------------------------------------------------ helpers

/**
 * Deep copy of a GameState. step() runs on every frame (60 times per second), so this is written by hand:
 * JSON.parse(JSON.stringify(...)) allocated a big string plus a full object graph per frame (GC pauses on
 * mid-range Android). The result is strictly equal (toEqual) to the JSON round trip: every field of
 * GameState is a number, string, boolean or null, or a plain array / object of those.
 */
export function cloneState(s: GameState): GameState {
  const l = s.level
  return {
    ...s,
    level: {
      ...l,
      waves: l.waves.map((w) => ({ aliens: w.aliens.map((a) => ({ ...a })) })),
      robotBonuses: { ...l.robotBonuses },
      boss: l.boss ? { ...l.boss } : null,
    },
    cooldownUntil: { ...s.cooldownUntil },
    robots: s.robots.map((r) => ({ ...r })),
    aliens: s.aliens.map((a) => ({ ...a })),
    pending: s.pending.map((p) => ({ ...p })),
  }
}

function secToTicks(sec: number, cfg: GameConfig): number {
  return Math.round(sec * cfg.tickRate)
}

function rand(state: GameState): number {
  const [v, next] = nextRandom(state.rngState)
  state.rngState = next
  return v
}

function randInt(state: GameState, n: number): number {
  return Math.min(Math.floor(rand(state) * n), n - 1)
}

function bonusFactor(state: GameState, r: RobotType): number {
  return 1 + state.level.robotBonuses[r] / 100
}

/** Speed in cells per second of an alien type. */
export function alienSpeedCellsPerSec(type: AlienType, cfg: GameConfig = GAME_CONFIG): number {
  return cfg.aliens[type].speed * cfg.speedScale
}

export function computeScore(state: GameState, cfg: GameConfig = GAME_CONFIG): number {
  return Math.round(
    state.kills * cfg.score.killPoints +
      state.energy +
      (state.status === 'victory' ? cfg.score.victoryBonus : 0) +
      state.cockpitPoints,
  )
}

/** Remaining placement cooldown in ms for a robot type (0 = ready). */
export function cooldownRemainingMs(state: GameState, type: RobotType, cfg: GameConfig = GAME_CONFIG): number {
  const ticks = Math.max(state.cooldownUntil[type] - state.tick, 0)
  return Math.round((ticks * MS_PER_SECOND) / cfg.tickRate)
}

export function robotAt(state: GameState, lane: number, col: number): Robot | undefined {
  return state.robots.find((r) => r.lane === lane && r.col === col)
}

// ------------------------------------------------------------------ creation

/** New game. `seed` drives lane selection (deterministic). */
export function createGame(level: LevelInput, seed = 1, cfg: GameConfig = GAME_CONFIG): GameState {
  const lvl = normalizeLevel(level, cfg)
  const state: GameState = {
    version: 1,
    level: lvl,
    tick: 0,
    accumulator: 0,
    speed: cfg.speedOptions[0],
    paused: false,
    status: 'playing',
    rngState: toSeed(seed),
    energy: cfg.energy.start,
    nextEnergyTick: secToTicks(cfg.energy.intervalSec, cfg),
    cooldownUntil: { generator: 0, laser: 0, shield: 0 },
    robots: [],
    aliens: [],
    pending: [],
    nextId: 1,
    wavesStarted: 0,
    nextWaveTick: secToTicks(cfg.waves.firstWaveDelaySec, cfg),
    kills: 0,
    robotsLost: 0,
    cockpitPoints: 0,
    score: 0,
  }
  state.score = computeScore(state, cfg)
  return state
}

// ------------------------------------------------------------------ actions

function fail(state: GameState, reason: ActionFailure): ActionResult {
  return { ok: false, reason, state, events: [] }
}

/** Place a robot. Costs energy, starts the type cooldown. */
export function placeRobot(
  prev: GameState,
  type: RobotType,
  lane: number,
  col: number,
  cfg: GameConfig = GAME_CONFIG,
): ActionResult {
  if (prev.status !== 'playing') return fail(prev, 'ended')
  if (prev.paused) return fail(prev, 'paused')
  if (!ROBOT_TYPES.includes(type)) return fail(prev, 'invalidType')
  if (!Number.isInteger(lane) || !Number.isInteger(col)) return fail(prev, 'invalidCell')
  if (lane < 0 || lane >= cfg.grid.lanes || col < 0 || col >= cfg.grid.cols) return fail(prev, 'invalidCell')
  if (robotAt(prev, lane, col)) return fail(prev, 'occupied')
  if (prev.tick < prev.cooldownUntil[type]) return fail(prev, 'cooldown')
  const rc = cfg.robots[type]
  if (prev.energy < rc.cost) return fail(prev, 'energy')

  const state = cloneState(prev)
  state.energy -= rc.cost
  state.cooldownUntil[type] = state.tick + secToTicks(rc.cooldownSec, cfg)
  const hp = type === 'shield' ? Math.round(rc.hp * bonusFactor(state, 'shield')) : rc.hp
  const robot: Robot = {
    id: state.nextId++,
    type,
    lane,
    col,
    hp,
    maxHp: hp,
    nextActionTick: type === 'generator' ? state.tick + secToTicks(cfg.robots.generator.intervalSec, cfg) : 0,
  }
  state.robots.push(robot)
  state.score = computeScore(state, cfg)
  return { ok: true, reason: null, state, events: [{ type: 'placed', tick: state.tick, robot: type, lane, col }] }
}

/** Recycle a robot: refunds floor(cost * 50 %). Does not reset the placement cooldown. */
export function recycleRobot(prev: GameState, lane: number, col: number, cfg: GameConfig = GAME_CONFIG): ActionResult {
  if (prev.status !== 'playing') return fail(prev, 'ended')
  if (prev.paused) return fail(prev, 'paused')
  const target = robotAt(prev, lane, col)
  if (!target) return fail(prev, 'empty')
  const state = cloneState(prev)
  state.robots = state.robots.filter((r) => r.id !== target.id)
  const refund = Math.floor(cfg.robots[target.type].cost * cfg.recycleRefundRatio)
  state.energy += refund
  state.score = computeScore(state, cfg)
  return {
    ok: true,
    reason: null,
    state,
    events: [{ type: 'recycled', tick: state.tick, robot: target.type, lane, col, refund }],
  }
}

export function setPaused(prev: GameState, paused: boolean): GameState {
  const state = cloneState(prev)
  state.paused = paused
  return state
}

/** Speed multiplier (must be one of config.speedOptions, otherwise ignored). */
export function setSpeed(prev: GameState, speed: number, cfg: GameConfig = GAME_CONFIG): GameState {
  const state = cloneState(prev)
  if (cfg.speedOptions.includes(speed)) state.speed = speed
  return state
}

/** Points earned in cockpit mode, added externally. Negative / NaN ignored. */
export function addCockpitPoints(prev: GameState, points: number, cfg: GameConfig = GAME_CONFIG): GameState {
  const state = cloneState(prev)
  if (Number.isFinite(points) && points > 0) state.cockpitPoints += Math.floor(points)
  state.score = computeScore(state, cfg)
  return state
}

/** Spawns an alien immediately (cockpit / tests / debug). x defaults to just outside the grid. */
export function addAlien(
  prev: GameState,
  a: { type: AlienType; lane: number; x?: number; hp?: number },
  cfg: GameConfig = GAME_CONFIG,
): GameState {
  const state = cloneState(prev)
  spawnAlien(state, a.type, a.lane, a.hp ?? cfg.aliens[a.type].baseHp, cfg, a.x)
  return state
}

function spawnAlien(state: GameState, type: AlienType, lane: number, hp: number, cfg: GameConfig, x?: number): Alien {
  const alien: Alien = {
    id: state.nextId++,
    type,
    lane,
    x: x ?? cfg.grid.cols + cfg.spawnOffset,
    hp,
    maxHp: hp,
    skippedShieldId: null,
    skipDone: false,
  }
  state.aliens.push(alien)
  return alien
}

// ------------------------------------------------------------------ step

/** Advances the simulation by dtMs of real time (x speed). Returns a new state + events of this step. */
export function step(prev: GameState, dtMs: number, cfg: GameConfig = GAME_CONFIG): StepResult {
  if (prev.paused || prev.status !== 'playing' || !(dtMs > 0) || !Number.isFinite(dtMs)) {
    return { state: prev, events: [] }
  }
  const state = cloneState(prev)
  const events: GameEvent[] = []
  state.accumulator += dtMs * cfg.tickRate * state.speed
  while (state.accumulator >= MS_PER_SECOND && state.status === 'playing') {
    state.accumulator -= MS_PER_SECOND
    runTick(state, events, cfg)
  }
  if (state.status !== 'playing') state.accumulator = 0
  state.score = computeScore(state, cfg)
  return { state, events }
}

/** Runs exactly n ticks regardless of the accumulator (handy for tests / simulation / bots). */
export function stepTicks(prev: GameState, n: number, cfg: GameConfig = GAME_CONFIG): StepResult {
  if (prev.paused || prev.status !== 'playing') return { state: prev, events: [] }
  const state = cloneState(prev)
  const events: GameEvent[] = []
  for (let i = 0; i < n && state.status === 'playing'; i++) runTick(state, events, cfg)
  state.score = computeScore(state, cfg)
  return { state, events }
}

function runTick(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  state.tick += 1
  tickEnergy(state, cfg)
  tickGenerators(state, events, cfg)
  tickWaves(state, events, cfg)
  tickSpawns(state, events, cfg)
  tickLasers(state, events, cfg)
  tickAliens(state, events, cfg)
  tickEnd(state, events, cfg)
}

function tickEnergy(state: GameState, cfg: GameConfig): void {
  if (state.tick >= state.nextEnergyTick) {
    state.energy += cfg.energy.amount
    state.nextEnergyTick += secToTicks(cfg.energy.intervalSec, cfg)
  }
}

function tickGenerators(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  const g = cfg.robots.generator
  for (const r of state.robots) {
    if (r.type !== 'generator' || state.tick < r.nextActionTick) continue
    const amount = Math.round(g.energyAmount * bonusFactor(state, 'generator'))
    state.energy += amount
    r.nextActionTick += secToTicks(g.intervalSec, cfg)
    events.push({ type: 'produced', tick: state.tick, lane: r.lane, col: r.col, amount })
  }
}

function tickWaves(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  const total = state.level.waves.length
  if (state.wavesStarted >= total || state.tick < state.nextWaveTick) return
  const index = state.wavesStarted
  const wave = state.level.waves[index]
  const interval = secToTicks(state.level.waveIntervalSec, cfg)
  const spread = Math.floor(interval * cfg.waves.spawnSpreadFraction)

  const list: { type: AlienType; hp: number }[] = []
  for (const g of wave.aliens) for (let i = 0; i < g.count; i++) list.push({ type: g.type, hp: g.hp })
  list.forEach((a, i) => {
    state.pending.push({ atTick: state.tick + Math.floor((i * spread) / list.length), type: a.type, hp: a.hp })
  })
  if (index === total - 1 && state.level.boss) {
    state.pending.push({
      atTick: state.tick + secToTicks(cfg.waves.bossSpawnDelaySec, cfg),
      type: 'boss',
      hp: state.level.boss.hp,
    })
  }
  state.pending.sort((a, b) => a.atTick - b.atTick) // stable: keeps insertion order for ties

  state.wavesStarted += 1
  state.nextWaveTick += interval
  events.push({ type: 'waveStart', tick: state.tick, wave: index + 1, totalWaves: total })
}

function tickSpawns(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  while (state.pending.length > 0 && state.pending[0].atTick <= state.tick) {
    const p = state.pending.shift() as GameState['pending'][number]
    const lane = randInt(state, cfg.grid.lanes)
    spawnAlien(state, p.type, lane, p.hp, cfg)
    if (p.type === 'boss') events.push({ type: 'bossSpawned', tick: state.tick, lane })
  }
}

function tickLasers(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  const dmg = (cfg.robots.laser.damagePerSec * bonusFactor(state, 'laser')) / cfg.tickRate
  for (const r of state.robots) {
    if (r.type !== 'laser') continue
    const cx = r.col + CENTER
    let target: Alien | null = null
    for (const a of state.aliens) {
      if (a.lane !== r.lane || a.x < cx) continue
      if (cfg.laserRequiresAlienOnGrid && a.x > cfg.grid.cols) continue
      if (!target || a.x < target.x) target = a
    }
    if (target) target.hp -= dmg
  }
  // Remove the dead after ALL lasers fired (so simultaneous lasers all count).
  // Compacted in place (state.aliens is this step's own clone): no new array per tick.
  const aliens = state.aliens
  let kept = 0
  for (let i = 0; i < aliens.length; i++) {
    const a = aliens[i]
    if (a.hp <= cfg.epsilon) {
      state.kills += 1
      events.push({ type: 'killed', tick: state.tick, alien: a.type, lane: a.lane, x: a.x, boss: a.type === 'boss' })
    } else aliens[kept++] = a
  }
  aliens.length = kept
}

function touches(a: Alien, r: Robot, cfg: GameConfig): boolean {
  const dx = a.x - (r.col + CENTER)
  return dx >= 0 && dx <= cfg.contactDistance
}

/**
 * Front-most robot (highest column) of the alien's lane that it touches, ignoring robot `skipId`.
 * One robot per cell, so the column order is total. Plain loop: no filter/sort allocation per alien per tick.
 */
function frontTouching(state: GameState, a: Alien, skipId: number | null, cfg: GameConfig): Robot | null {
  let best: Robot | null = null
  for (const r of state.robots) {
    if (r.lane !== a.lane || r.id === skipId || !touches(a, r, cfg)) continue
    if (!best || r.col > best.col) best = r
  }
  return best
}

/** The robot an alien is currently chewing (null = free to walk). Handles the flyer's one free hop. */
function resolveBlocker(state: GameState, a: Alien, cfg: GameConfig): Robot | null {
  if (a.skippedShieldId !== null) {
    let s: Robot | null = null
    for (const r of state.robots) {
      if (r.id === a.skippedShieldId && r.lane === a.lane) {
        s = r
        break
      }
    }
    if (!s || !touches(a, s, cfg)) {
      a.skippedShieldId = null
      a.skipDone = true
    }
  }
  const front = frontTouching(state, a, a.skippedShieldId, cfg)
  if (front && front.type === 'shield' && cfg.aliens[a.type].hopsFirstShield && !a.skipDone && a.skippedShieldId === null) {
    a.skippedShieldId = front.id // flies over this one, then chews whatever touches behind it
    return frontTouching(state, a, front.id, cfg)
  }
  return front
}

function tickAliens(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  for (const a of state.aliens) {
    const blocker = resolveBlocker(state, a, cfg)
    if (blocker) {
      blocker.hp -= cfg.aliens[a.type].chewDps / cfg.tickRate
      if (blocker.hp <= cfg.epsilon) {
        state.robots = state.robots.filter((r) => r.id !== blocker.id)
        state.robotsLost += 1
        events.push({
          type: 'robotDestroyed',
          tick: state.tick,
          robot: blocker.type,
          lane: blocker.lane,
          col: blocker.col,
        })
      }
    } else {
      a.x -= alienSpeedCellsPerSec(a.type, cfg) / cfg.tickRate
    }
  }
}

function tickEnd(state: GameState, events: GameEvent[], cfg: GameConfig): void {
  if (state.aliens.some((a) => a.x < 0)) {
    state.status = 'defeat'
    state.score = computeScore(state, cfg)
    events.push({ type: 'defeat', tick: state.tick, score: state.score })
    return
  }
  if (state.wavesStarted >= state.level.waves.length && state.pending.length === 0 && state.aliens.length === 0) {
    state.status = 'victory'
    state.score = computeScore(state, cfg)
    events.push({ type: 'victory', tick: state.tick, score: state.score })
  }
}
