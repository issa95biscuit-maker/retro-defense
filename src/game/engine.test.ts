import { describe, expect, test } from '@jest/globals'
import {
  GAME_CONFIG,
  GameState,
  TRAINING_LEVEL,
  addAlien,
  addCockpitPoints,
  alienSpeedCellsPerSec,
  computeScore,
  cooldownRemainingMs,
  createGame,
  normalizeLevel,
  placeRobot,
  recycleRobot,
  setPaused,
  setSpeed,
  step,
  stepTicks,
} from './index'
import { cloneState } from './engine'
import { QUIET, json, ofType, put, quietGame, run } from './test-helpers'

const C = GAME_CONFIG

describe('fixed timestep', () => {
  test('1000 ms = 60 ticks, whatever the frame slicing', () => {
    const a = step(quietGame(), 1000, QUIET).state
    expect(a.tick).toBe(60)
    let b = quietGame()
    for (let i = 0; i < 10; i++) b = step(b, 100, QUIET).state
    expect(b.tick).toBe(60)
    let c = quietGame()
    for (let i = 0; i < 1000; i++) c = step(c, 1, QUIET).state
    expect(c.tick).toBe(60)
    expect(json(b)).toEqual(json(c))
  })

  test('sub-tick remainder is accumulated, not lost', () => {
    let s = quietGame()
    s = step(s, 10, QUIET).state // 0.6 tick
    expect(s.tick).toBe(0)
    s = step(s, 10, QUIET).state // 1.2 ticks total
    expect(s.tick).toBe(1)
    expect(s.accumulator).toBeCloseTo(200, 6)
  })

  test('speed x2 runs twice as many ticks; invalid speeds are ignored', () => {
    let s = setSpeed(quietGame(), 2, QUIET)
    expect(s.speed).toBe(2)
    s = step(s, 1000, QUIET).state
    expect(s.tick).toBe(120)
    expect(setSpeed(s, 3, QUIET).speed).toBe(2)
    expect(setSpeed(s, 1, QUIET).speed).toBe(1)
  })

  test('pause freezes everything (and actions are refused)', () => {
    let s = setPaused(quietGame(), true)
    const r = step(s, 5000, QUIET)
    expect(r.state.tick).toBe(0)
    expect(r.events).toEqual([])
    expect(placeRobot(s, 'generator', 0, 0, QUIET)).toMatchObject({ ok: false, reason: 'paused' })
    s = setPaused(s, false)
    expect(step(s, 1000, QUIET).state.tick).toBe(60)
  })

  test('step does not mutate its input and ignores bad dt', () => {
    const s = quietGame()
    const frozen = JSON.stringify(s)
    step(s, 1000, QUIET)
    expect(JSON.stringify(s)).toBe(frozen)
    expect(step(s, NaN, QUIET).state.tick).toBe(0)
    expect(step(s, -50, QUIET).state.tick).toBe(0)
  })
})

describe('energy', () => {
  test('starts at 50, +25 every 8 s', () => {
    let s = quietGame()
    expect(s.energy).toBe(50)
    s = run(s, 479, QUIET).state
    expect(s.energy).toBe(50)
    s = run(s, 1, QUIET).state // tick 480 = 8 s
    expect(s.energy).toBe(75)
    s = run(s, 480, QUIET).state
    expect(s.energy).toBe(100)
    s = run(s, 480 * 3, QUIET).state
    expect(s.energy).toBe(175)
  })

  test('generator: +25 every 6 s, first production 6 s after placement', () => {
    let s = quietGame()
    s = placeRobot(s, 'generator', 2, 0, QUIET).state // energy 0
    expect(s.energy).toBe(0)
    s = run(s, 359, QUIET).state
    expect(s.energy).toBe(0)
    s = run(s, 1, QUIET).state // 6 s
    expect(s.energy).toBe(25)
    s = run(s, 120, QUIET).state // 8 s global tick fires at tick 480 -> +25 ; 12 s gen not yet
    expect(s.tick).toBe(480)
    expect(s.energy).toBe(50)
    s = run(s, 240, QUIET).state // tick 720 = 12 s => gen +25
    expect(s.energy).toBe(75)
  })

  test('generator production emits a "produced" event (visual feedback only)', () => {
    let s = quietGame()
    s = placeRobot(s, 'generator', 2, 3, QUIET).state
    const r = run(s, 360, QUIET)
    expect(ofType(r.events, 'produced')).toEqual([{ type: 'produced', tick: 360, lane: 2, col: 3, amount: 25 }])
    expect(r.state.energy).toBe(25)
  })

  test('two generators stack; recycling one stops its production', () => {
    let s = quietGame()
    s.energy = 500
    s = put(s, 'generator', 0, 0, QUIET)
    s = put(s, 'generator', 1, 0, QUIET)
    s = run(s, 360, QUIET).state
    expect(s.energy).toBe(550)
    s = recycleRobot(s, 1, 0, QUIET).state // +25
    expect(s.energy).toBe(575)
    s = run(s, 360, QUIET).state // tick 720: global +25 (tick 480) and the one remaining generator +25 (tick 720)
    expect(s.energy).toBe(625)
  })

  test('generator bonus % multiplies produced energy', () => {
    let s = quietGame({ waves: [{ aliens: [] }], robotBonuses: { generator: 20 } })
    s = placeRobot(s, 'generator', 0, 0, QUIET).state
    s = run(s, 360, QUIET).state
    expect(s.energy).toBe(30) // 25 * 1.2
  })
})

describe('costs, cooldown, recycle', () => {
  test('costs are deducted: 50 / 100 / 75', () => {
    let s = quietGame()
    s.energy = 1000
    s = put(s, 'generator', 0, 0, QUIET)
    expect(s.energy).toBe(1000)
    const gen = placeRobot({ ...s, cooldownUntil: { generator: 0, laser: 0, shield: 0 } }, 'generator', 0, 1, QUIET)
    expect(gen.state.energy).toBe(950)
    const las = placeRobot(s, 'laser', 1, 0, QUIET)
    expect(las.state.energy).toBe(900)
    const sh = placeRobot(s, 'shield', 1, 1, QUIET)
    expect(sh.state.energy).toBe(925)
    expect(sh.state.robots[sh.state.robots.length - 1]).toMatchObject({ hp: 600, maxHp: 600 })
    expect(las.state.robots[las.state.robots.length - 1]).toMatchObject({ hp: 120 })
    expect(gen.state.robots[gen.state.robots.length - 1]).toMatchObject({ hp: 100 })
  })

  test('refuses when energy is insufficient', () => {
    const s = quietGame() // 50 energy
    expect(placeRobot(s, 'laser', 0, 0, QUIET)).toMatchObject({ ok: false, reason: 'energy' })
    expect(placeRobot(s, 'shield', 0, 0, QUIET)).toMatchObject({ ok: false, reason: 'energy' })
    expect(placeRobot(s, 'generator', 0, 0, QUIET).ok).toBe(true)
  })

  test('refuses invalid or occupied cells and unknown types', () => {
    let s = quietGame()
    s.energy = 1000
    expect(placeRobot(s, 'generator', 5, 0, QUIET).reason).toBe('invalidCell')
    expect(placeRobot(s, 'generator', 0, 9, QUIET).reason).toBe('invalidCell')
    expect(placeRobot(s, 'generator', -1, 0, QUIET).reason).toBe('invalidCell')
    expect(placeRobot(s, 'generator', 0.5, 0, QUIET).reason).toBe('invalidCell')
    // @ts-expect-error invalid type on purpose
    expect(placeRobot(s, 'nuke', 0, 0, QUIET).reason).toBe('invalidType')
    s = placeRobot(s, 'generator', 0, 0, QUIET).state
    s = run(s, 300, QUIET).state
    expect(placeRobot(s, 'laser', 0, 0, QUIET).reason).toBe('occupied')
    expect(placeRobot(s, 'laser', 4, 8, QUIET).ok).toBe(true)
  })

  test('5 s cooldown per robot type, other types stay available', () => {
    let s = quietGame()
    s.energy = 1000
    s = placeRobot(s, 'laser', 0, 0, QUIET).state
    expect(cooldownRemainingMs(s, 'laser', QUIET)).toBe(5000)
    expect(placeRobot(s, 'laser', 1, 0, QUIET)).toMatchObject({ ok: false, reason: 'cooldown' })
    expect(placeRobot(s, 'shield', 1, 0, QUIET).ok).toBe(true)
    expect(placeRobot(s, 'generator', 2, 0, QUIET).ok).toBe(true)
    s = run(s, 299, QUIET).state
    expect(cooldownRemainingMs(s, 'laser', QUIET)).toBe(17) // 16.67 ms rounded;
    expect(placeRobot(s, 'laser', 1, 0, QUIET).reason).toBe('cooldown')
    s = run(s, 1, QUIET).state
    expect(cooldownRemainingMs(s, 'laser', QUIET)).toBe(0)
    expect(placeRobot(s, 'laser', 1, 0, QUIET).ok).toBe(true)
  })

  test('a refused placement costs nothing and starts no cooldown', () => {
    const s = quietGame()
    const r = placeRobot(s, 'laser', 0, 0, QUIET)
    expect(r.ok).toBe(false)
    expect(r.state).toBe(s)
    expect(r.events).toEqual([])
  })

  test('placed event is emitted', () => {
    const r = placeRobot(quietGame(), 'generator', 3, 4, QUIET)
    expect(r.events).toEqual([{ type: 'placed', tick: 0, robot: 'generator', lane: 3, col: 4 }])
  })

  test('recycle refunds 50 % of cost (25 / 50 / 37) and frees the cell', () => {
    for (const [type, refund] of [
      ['generator', 25],
      ['laser', 50],
      ['shield', 37],
    ] as const) {
      let s = quietGame()
      s.energy = 1000
      s = put(s, type, 2, 3, QUIET)
      const r = recycleRobot(s, 2, 3, QUIET)
      expect(r.ok).toBe(true)
      expect(r.state.energy).toBe(1000 + refund)
      expect(r.state.robots).toHaveLength(0)
      expect(r.events).toEqual([{ type: 'recycled', tick: 0, robot: type, lane: 2, col: 3, refund }])
    }
    expect(recycleRobot(quietGame(), 0, 0, QUIET)).toMatchObject({ ok: false, reason: 'empty' })
  })

  test('recycling does not reset the placement cooldown', () => {
    let s = quietGame()
    s.energy = 1000
    s = placeRobot(s, 'laser', 0, 0, QUIET).state
    s = recycleRobot(s, 0, 0, QUIET).state
    expect(placeRobot(s, 'laser', 0, 0, QUIET).reason).toBe('cooldown')
  })
})

describe('laser', () => {
  test('20 dmg/s: a 100 HP alien dies exactly 5 s (300 ticks) after the laser starts firing', () => {
    let s = quietGame()
    s.energy = 500
    s = put(s, 'laser', 2, 0, QUIET)
    s = addAlien(s, { type: 'fast', lane: 2, x: 8, hp: 100 }, QUIET)
    const a = run(s, 299, QUIET)
    expect(a.events).toEqual([])
    expect(a.state.aliens).toHaveLength(1)
    expect(a.state.aliens[0].hp).toBeGreaterThan(0)
    expect(a.state.aliens[0].hp).toBeLessThan(1)
    const b = run(a.state, 1, QUIET)
    expect(b.state.aliens).toHaveLength(0)
    expect(b.state.kills).toBe(1)
    expect(ofType(b.events, 'killed')).toEqual([
      expect.objectContaining({ type: 'killed', tick: 300, alien: 'fast', lane: 2, boss: false }),
    ])
  })

  test('laser bonus +50 % => 30 dmg/s => 100 HP in 200 ticks', () => {
    let s = quietGame({ waves: [{ aliens: [] }], robotBonuses: { laser: 50 } })
    s.energy = 500
    s = put(s, 'laser', 0, 0, QUIET)
    s = addAlien(s, { type: 'fast', lane: 0, x: 8, hp: 100 }, QUIET)
    expect(run(s, 199, QUIET).state.kills).toBe(0)
    expect(run(s, 200, QUIET).state.kills).toBe(1)
  })

  test('two lasers in a lane double the damage', () => {
    let s = quietGame()
    s = put(s, 'laser', 1, 0, QUIET)
    s = put(s, 'laser', 1, 1, QUIET)
    s = addAlien(s, { type: 'fast', lane: 1, x: 8, hp: 100 }, QUIET)
    expect(run(s, 149, QUIET).state.kills).toBe(0)
    expect(run(s, 150, QUIET).state.kills).toBe(1)
  })

  test('only shoots its own lane, and only aliens ahead of it', () => {
    let s = quietGame()
    s = put(s, 'laser', 2, 4, QUIET)
    s = addAlien(s, { type: 'tank', lane: 1, x: 8 }, QUIET) // other lane
    s = addAlien(s, { type: 'tank', lane: 2, x: 2.2 }, QUIET) // behind (center of col 4 = 4.5)
    const r = run(s, 120, QUIET).state
    expect(r.aliens.every((a) => a.hp === 300)).toBe(true)
  })

  test('targets the first (closest) alien of the lane', () => {
    let s = quietGame()
    s = put(s, 'laser', 0, 0, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0, x: 8 }, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0, x: 5 }, QUIET)
    const r = run(s, 60, QUIET).state
    const far = r.aliens.find((a) => a.x > 7) as GameState['aliens'][number]
    const near = r.aliens.find((a) => a.x < 6) as GameState['aliens'][number]
    expect(far.hp).toBe(300)
    expect(near.hp).toBeCloseTo(280, 5)
  })

  test('does not shoot aliens still outside the grid', () => {
    let s = quietGame()
    s = put(s, 'laser', 0, 0, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0 }, QUIET) // x = 9.5
    expect(run(s, 30, QUIET).state.aliens[0].hp).toBe(300)
  })

  test('kills give 10 points each', () => {
    let s = quietGame()
    s = put(s, 'laser', 0, 0, QUIET)
    s = addAlien(s, { type: 'fast', lane: 0, x: 8, hp: 20 }, QUIET)
    const r = run(s, 60, QUIET).state
    expect(r.kills).toBe(1)
    expect(r.score).toBe(10 + r.energy)
  })
})

describe('aliens: speed, chewing, shields', () => {
  test('speed units: raw speed x speedScale cells/s', () => {
    expect(alienSpeedCellsPerSec('fast')).toBeCloseTo(1.6 * C.speedScale, 9)
    let s = quietGame()
    s = addAlien(s, { type: 'fast', lane: 0, x: 8 }, QUIET)
    s = addAlien(s, { type: 'tank', lane: 1, x: 8 }, QUIET)
    s = addAlien(s, { type: 'flyer', lane: 2, x: 8 }, QUIET)
    const r = run(s, 600, QUIET).state // 10 s
    expect(8 - r.aliens[0].x).toBeCloseTo(10 * 1.6 * C.speedScale, 6)
    expect(8 - r.aliens[1].x).toBeCloseTo(10 * 0.7 * C.speedScale, 6)
    expect(8 - r.aliens[2].x).toBeCloseTo(10 * 1.2 * C.speedScale, 6)
  })

  test('an alien stops at a robot and chews it until it is destroyed, then walks on', () => {
    let s = quietGame()
    s = put(s, 'shield', 3, 3, QUIET) // center 3.5
    s = addAlien(s, { type: 'tank', lane: 3, x: 5 }, QUIET)
    // reaches x = 4.0 (3.5 + contactDistance)
    const a = run(s, 900, QUIET).state
    const alien = a.aliens[0]
    expect(alien.x).toBeGreaterThan(3.99)
    expect(alien.x).toBeLessThan(4.01)
    const stuckX = alien.x
    const b = run(a, 60, QUIET).state
    expect(b.aliens[0].x).toBe(stuckX)
    const shield = b.robots[0]
    expect(shield.hp).toBeLessThan(600)
    // 600 HP at 25 dps = 24 s = 1440 ticks of chewing
    const c = run(b, 2000, QUIET)
    expect(c.state.robots).toHaveLength(0)
    expect(c.state.robotsLost).toBe(1)
    expect(ofType(c.events, 'robotDestroyed')).toEqual([expect.objectContaining({ robot: 'shield', lane: 3, col: 3 })])
    const d = run(c.state, 300, QUIET).state
    expect(d.aliens[0].x).toBeLessThan(stuckX - 0.5)
  })

  test('chew damage is exact: tank 25 dps on a 600 HP shield takes 1440 ticks', () => {
    let s = quietGame()
    s = put(s, 'shield', 0, 0, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0, x: 1.0 }, QUIET) // already touching (dx = 0.5)
    expect(run(s, 1439, QUIET).state.robots).toHaveLength(1)
    expect(run(s, 1440, QUIET).state.robots).toHaveLength(0)
  })

  test('shield bonus +50 % => 900 HP', () => {
    let s = quietGame({ waves: [{ aliens: [] }], robotBonuses: { shield: 50 } })
    s.energy = 100
    s = placeRobot(s, 'shield', 0, 0, QUIET).state
    expect(s.robots[0]).toMatchObject({ hp: 900, maxHp: 900 })
  })

  test('a shield keeps a fast alien away from the laser behind it', () => {
    let s = quietGame()
    s = put(s, 'shield', 0, 6, QUIET)
    s = put(s, 'laser', 0, 1, QUIET)
    s = addAlien(s, { type: 'fast', lane: 0, x: 8.5, hp: 100 }, QUIET)
    const r = run(s, 3000, QUIET)
    expect(r.state.robots.some((x) => x.type === 'laser')).toBe(true)
    expect(r.state.status).toBe('playing')
  })

  test('a laser behind a shield kills a tank before it chews through (600 HP vs 300 HP)', () => {
    let s = quietGame()
    s = put(s, 'shield', 0, 5, QUIET)
    s = put(s, 'laser', 0, 1, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0, x: 8.5 }, QUIET)
    const r = run(s, 4000, QUIET)
    expect(r.state.kills).toBe(1)
    expect(r.state.robots.some((x) => x.type === 'shield')).toBe(true)
  })
})

describe('flyer', () => {
  test('flies over the FIRST shield it meets (no damage), but is stopped by the second', () => {
    let s = quietGame()
    s = put(s, 'shield', 0, 5, QUIET) // center 5.5
    s = put(s, 'shield', 0, 2, QUIET) // center 2.5
    s = addAlien(s, { type: 'flyer', lane: 0, x: 8 }, QUIET)
    // flyer speed 0.18 cells/s = 0.003 / tick. Passes x=5.5 at tick ~833.
    let r = run(s, 1100, QUIET).state // x ~ 4.7
    expect(r.aliens[0].x).toBeLessThan(5.5)
    expect(r.aliens[0].x).toBeGreaterThan(4)
    expect(r.robots.find((x) => x.col === 5)?.hp).toBe(600) // untouched
    expect(r.aliens[0].skipDone).toBe(true)
    // stops at 3.0 and chews the second shield
    r = run(r, 1000, QUIET).state
    expect(r.aliens[0].x).toBeGreaterThan(2.99)
    expect(r.aliens[0].x).toBeLessThan(3.01)
    expect(r.robots.find((x) => x.col === 2)?.hp as number).toBeLessThan(600)
    expect(r.robots.find((x) => x.col === 5)?.hp).toBe(600)
  })

  test('a fast alien is stopped by that same first shield', () => {
    let s = quietGame()
    s = put(s, 'shield', 0, 5, QUIET)
    s = addAlien(s, { type: 'fast', lane: 0, x: 8 }, QUIET)
    const r = run(s, 1200, QUIET).state
    expect(r.aliens[0].x).toBeGreaterThan(5.99)
    expect(r.aliens[0].x).toBeLessThan(6.01)
    expect(r.robots[0].hp).toBeLessThan(600)
  })

  test('the hop is only for shields: the flyer chews other robots, then still hops the first shield it meets', () => {
    let s = quietGame()
    s = put(s, 'generator', 0, 6, QUIET) // 100 HP, chewed at 12 dps
    s = put(s, 'shield', 0, 4, QUIET)
    s = addAlien(s, { type: 'flyer', lane: 0, x: 7.5 }, QUIET)
    let r = run(s, 300, QUIET).state
    expect(r.robots.find((x) => x.type === 'generator')?.hp as number).toBeLessThan(100)
    r = run(r, 1200, QUIET).state // generator dies after 8.3 s, then flyer reaches the shield
    expect(r.robots.some((x) => x.type === 'generator')).toBe(false)
    r = run(r, 1200, QUIET).state
    expect(r.robots.find((x) => x.type === 'shield')?.hp).toBe(600)
    expect(r.aliens[0].x).toBeLessThan(4.5)
  })
})

describe('per-tick work without allocations (same results)', () => {
  test('lasers remove the dead in place on the new state; the previous state keeps its aliens', () => {
    let s = quietGame()
    s = put(s, 'laser', 1, 0, QUIET)
    s = addAlien(s, { type: 'fast', lane: 1, x: 3, hp: 0.2 }, QUIET)
    s = addAlien(s, { type: 'fast', lane: 3, x: 6 }, QUIET)
    s = addAlien(s, { type: 'fast', lane: 1, x: 7 }, QUIET)
    const before = json(s)
    const r = stepTicks(s, 1, QUIET)
    expect(json(s)).toEqual(before) // step never mutates its input
    expect(s.aliens).toHaveLength(3)
    expect(r.state.kills).toBe(1)
    expect(r.state.aliens.map((a) => a.x > 5)).toEqual([true, true]) // survivors kept, in order
    expect(r.state.aliens[0].lane).toBe(3)
  })

  test('the front-most touching robot blocks, whatever the placement order', () => {
    let s = quietGame()
    s = put(s, 'laser', 2, 3, QUIET) // placed first, behind
    s = put(s, 'shield', 2, 4, QUIET) // placed second, in front
    s = addAlien(s, { type: 'tank', lane: 2, x: 5 }, QUIET)
    const r = run(s, 120, QUIET).state
    expect(r.robots.find((x) => x.type === 'shield')?.hp as number).toBeLessThan(600)
    expect(r.robots.find((x) => x.type === 'laser')?.hp).toBe(s.robots.find((x) => x.type === 'laser')?.hp)
  })
})

describe('waves, boss, victory, defeat', () => {
  test('waves start at 20 s then every interval (default 25 s); aliens are spread, lanes in range', () => {
    let s = createGame(TRAINING_LEVEL, 7)
    const r1 = run(s, 1199)
    expect(ofType(r1.events, 'waveStart')).toHaveLength(0)
    const r2 = run(r1.state, 1)
    expect(ofType(r2.events, 'waveStart')).toEqual([{ type: 'waveStart', tick: 1200, wave: 1, totalWaves: 5 }])
    expect(r2.state.aliens).toHaveLength(1) // first alien immediately, others spread
    const r3 = run(r2.state, 1500)
    expect(ofType(r3.events, 'waveStart')).toEqual([{ type: 'waveStart', tick: 2700, wave: 2, totalWaves: 5 }])
    const lanes = r3.state.aliens.map((a) => a.lane)
    expect(lanes.every((l) => Number.isInteger(l) && l >= 0 && l < 5)).toBe(true)
    expect(r3.state.pending.length + r3.state.aliens.length + r3.state.kills).toBe(7)
  })

  test('custom waveIntervalSec', () => {
    const lvl = { waves: [{ aliens: [] }, { aliens: [] }], waveIntervalSec: 10 }
    const r = run(createGame(lvl, 1), 2000)
    expect(ofType(r.events, 'waveStart').map((e) => e.tick)).toEqual([1200, 1800])
  })

  test('victory: all waves spawned and all aliens dead => +500', () => {
    let s = createGame({ waves: [{ aliens: [{ type: 'fast', hp: 100, count: 2 }] }] }, 3)
    s.energy = 2000
    for (let lane = 0; lane < 5; lane++) s = put(s, 'laser', lane, 0)
    s = addCockpitPoints(s, 120)
    let events: ReturnType<typeof run>['events'] = []
    for (let i = 0; i < 20_000 && s.status === 'playing'; i++) {
      const r = run(s, 60)
      s = r.state
      events = events.concat(r.events)
    }
    expect(s.status).toBe('victory')
    expect(s.kills).toBe(2)
    expect(s.score).toBe(2 * 10 + s.energy + 500 + 120)
    expect(ofType(events, 'victory')).toHaveLength(1)
    expect(ofType(events, 'victory')[0].score).toBe(s.score)
    // after the end nothing moves anymore
    const frozen = step(s, 5000)
    expect(frozen.state).toBe(s)
    expect(placeRobot(s, 'generator', 0, 1)).toMatchObject({ ok: false, reason: 'ended' })
  })

  test('defeat: an alien reaching column < 0 ends the game (no victory bonus)', () => {
    let s = createGame({ waves: [{ aliens: [{ type: 'fast', hp: 100, count: 1 }] }] }, 5)
    let events: ReturnType<typeof run>['events'] = []
    for (let i = 0; i < 20_000 && s.status === 'playing'; i++) {
      const r = run(s, 60)
      s = r.state
      events = events.concat(r.events)
    }
    expect(s.status).toBe('defeat')
    expect(s.aliens.some((a) => a.x < 0)).toBe(true)
    expect(ofType(events, 'defeat')).toHaveLength(1)
    expect(s.score).toBe(s.energy) // 0 kills, no bonus
    expect(ofType(events, 'victory')).toHaveLength(0)
  })

  test('fast alien crossing time matches the documented speed (~40 s)', () => {
    let s = quietGame()
    s = addAlien(s, { type: 'fast', lane: 0 }, QUIET)
    const r = run(s, 60 * 45, QUIET)
    expect(r.state.status).toBe('defeat')
    const defeat = ofType(r.events, 'defeat')[0]
    expect(defeat.tick).toBeGreaterThan(60 * 39)
    expect(defeat.tick).toBeLessThan(60 * 41)
  })

  test('boss: spawns during the final wave only, with the level HP, slow, and must be killed', () => {
    const lvl = {
      waves: [{ aliens: [{ type: 'fast', hp: 100, count: 1 }] }, { aliens: [{ type: 'fast', hp: 100, count: 1 }] }],
      boss: { hp: 500 },
    }
    let s = createGame(lvl, 11)
    s.energy = 2000
    for (let lane = 0; lane < 5; lane++) s = put(s, 'laser', lane, 0)
    let events: ReturnType<typeof run>['events'] = []
    let sawBoss: GameState['aliens'][number] | undefined
    for (let i = 0; i < 30_000 && s.status === 'playing'; i++) {
      const r = run(s, 30)
      s = r.state
      events = events.concat(r.events)
      sawBoss = sawBoss ?? s.aliens.find((a) => a.type === 'boss')
    }
    const boss = ofType(events, 'bossSpawned')
    expect(boss).toHaveLength(1)
    expect(boss[0].tick).toBe(1200 + 1500 + 8 * 60) // final wave start + 8 s
    expect(sawBoss).toMatchObject({ type: 'boss', maxHp: 500 })
    expect(alienSpeedCellsPerSec('boss')).toBeLessThan(alienSpeedCellsPerSec('tank'))
    const kills = ofType(events, 'killed')
    expect(kills.filter((k) => k.boss)).toHaveLength(1)
    expect(kills).toHaveLength(3)
    expect(s.status).toBe('victory')
    expect(ofType(events, 'waveStart')).toHaveLength(2)
  })

  test('no boss when the level has none', () => {
    const r = run(createGame(TRAINING_LEVEL, 1), 20_000)
    expect(ofType(r.events, 'bossSpawned')).toHaveLength(0)
  })

  test('boss HP defaults to the config when the level gives null (n/d)', () => {
    expect(normalizeLevel({ waves: [], boss: { hp: null } }).boss).toEqual({ hp: C.aliens.boss.baseHp })
  })

  test('the training level is lost with no defence and won by a simple bot', () => {
    const idle = (() => {
      let s = createGame(TRAINING_LEVEL, 1)
      for (let i = 0; i < 20_000 && s.status === 'playing'; i++) s = run(s, 60).state
      return s
    })()
    expect(idle.status).toBe('defeat')

    let s = createGame(TRAINING_LEVEL, 1)
    const plan: [Parameters<typeof placeRobot>[1], number, number][] = [
      ['generator', 0, 0],
      ['generator', 1, 0],
      ['generator', 2, 0],
      ['laser', 0, 1],
      ['laser', 1, 1],
      ['laser', 2, 1],
      ['laser', 3, 1],
      ['laser', 4, 1],
      ['shield', 0, 5],
      ['shield', 3, 5],
      ['shield', 4, 5],
      ['shield', 1, 5],
      ['shield', 2, 5],
      ['laser', 0, 2],
      ['laser', 1, 2],
      ['laser', 2, 2],
      ['laser', 3, 2],
      ['laser', 4, 2],
    ]
    for (let i = 0; i < 20_000 && s.status === 'playing'; i++) {
      s = run(s, 30).state
      for (const [t, l, c] of plan) {
        if (placeRobot(s, t, l, c).ok && !s.robots.some((r) => r.lane === l && r.col === c)) {
          s = placeRobot(s, t, l, c).state
          break
        }
      }
    }
    expect(s.status).toBe('victory')
    expect(s.score).toBeGreaterThan(500)
  })
})

describe('score & cockpit', () => {
  test('score = kills*10 + energy + 500 on victory + cockpit points', () => {
    let s = quietGame()
    expect(s.score).toBe(50)
    s = addCockpitPoints(s, 30, QUIET)
    expect(s.cockpitPoints).toBe(30)
    expect(s.score).toBe(80)
    s = addCockpitPoints(s, -5, QUIET)
    s = addCockpitPoints(s, NaN, QUIET)
    expect(s.cockpitPoints).toBe(30)
    expect(computeScore({ ...s, kills: 4, status: 'victory' }, QUIET)).toBe(40 + 50 + 500 + 30)
  })

  test('score follows energy changes live', () => {
    let s = quietGame()
    s = placeRobot(s, 'generator', 0, 0, QUIET).state
    expect(s.score).toBe(0)
    s = run(s, 360, QUIET).state
    expect(s.score).toBe(25)
  })
})

describe('serialization & determinism', () => {
  const script = (s: GameState, from: number, to: number) => {
    // deterministic scripted "player" acting on absolute ticks, using stepTicks of 10
    let events: ReturnType<typeof run>['events'] = []
    for (let t = from; t < to; t += 10) {
      if (t === 60) s = placeRobot(s, 'generator', 0, 0).state
      if (t === 500) s = placeRobot(s, 'generator', 1, 0).state
      if (t === 900) s = placeRobot(s, 'laser', 2, 1).state
      if (t === 1300) s = placeRobot(s, 'laser', 1, 1).state
      if (t === 1700) s = placeRobot(s, 'shield', 0, 5).state
      if (t === 2000) s = placeRobot(s, 'laser', 0, 1).state
      if (t === 2400) s = addCockpitPoints(s, 90)
      if (t === 2600) s = setSpeed(s, 2)
      const r = run(s, 10)
      s = r.state
      events = events.concat(r.events)
    }
    return { s, events }
  }

  test('JSON round-trip mid-game continues identically', () => {
    const start = createGame(TRAINING_LEVEL, 99)
    const first = script(start, 0, 2500)
    expect(first.s.aliens.length + first.s.kills).toBeGreaterThan(0)
    const restored = JSON.parse(JSON.stringify(first.s)) as GameState
    expect(restored).toEqual(first.s)
    expect(JSON.stringify(restored)).toBe(JSON.stringify(first.s))
    const a = script(first.s, 2500, 9000)
    const b = script(restored, 2500, 9000)
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s))
    expect(b.events).toEqual(a.events)
  })

  test('state holds only JSON-safe values (no undefined / NaN / Infinity / functions)', () => {
    const { s } = script(createGame(TRAINING_LEVEL, 5), 0, 3000)
    const check = (v: unknown, path: string): void => {
      if (v === null) return
      if (typeof v === 'number') return void expect(Number.isFinite(v)).toBe(true)
      if (typeof v === 'string' || typeof v === 'boolean') return
      if (Array.isArray(v)) return v.forEach((x, i) => check(x, path + '[' + i + ']'))
      if (typeof v === 'object') {
        expect(Object.getPrototypeOf(v)).toBe(Object.prototype)
        for (const [k, x] of Object.entries(v as object)) check(x, path + '.' + k)
        return
      }
      throw new Error('non JSON value at ' + path)
    }
    check(s, 'state')
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  })

  test('same seed => identical game; frame slicing does not matter', () => {
    const a = script(createGame(TRAINING_LEVEL, 2026), 0, 6000)
    const b = script(createGame(TRAINING_LEVEL, 2026), 0, 6000)
    expect(JSON.stringify(a.s)).toBe(JSON.stringify(b.s))
    expect(a.events).toEqual(b.events)
    // different slicing of real time: 1000 ms in one call vs 61 odd frames
    let x = createGame(TRAINING_LEVEL, 4)
    let y = createGame(TRAINING_LEVEL, 4)
    x = step(x, 30_000).state
    for (let i = 0; i < 300; i++) y = step(y, 100).state
    expect(JSON.stringify(x)).toBe(JSON.stringify(y))
  })

  test('different seed => different lanes', () => {
    const lanesOf = (seed: number) => {
      const s = run(createGame(TRAINING_LEVEL, seed), 1200 + 1500 * 2).state
      return [...s.aliens.map((a) => a.lane), s.rngState].join(',')
    }
    expect(lanesOf(1)).not.toBe(lanesOf(2))
    expect(lanesOf(1)).toBe(lanesOf(1))
  })
})

describe('level normalization', () => {
  test('defaults, null bonuses ("n/d"), aliases, clamps', () => {
    const lvl = normalizeLevel({
      waves: [
        {
          aliens: [
            { type: 'Rapide', hp: null, count: 3 },
            { type: 'volant', hp: 150, count: 2 },
            { type: 'dragon', hp: 1, count: 9 },
            { type: 'tank', hp: 300, count: 0 },
          ],
        },
      ],
      robotBonuses: { generator: null, laser: 80, shield: -5 },
    })
    expect(lvl.waveIntervalSec).toBe(25)
    expect(lvl.robotBonuses).toEqual({ generator: 0, laser: 50, shield: 0 })
    expect(lvl.boss).toBeNull()
    expect(lvl.waves[0].aliens).toEqual([
      { type: 'fast', hp: 100, count: 3 },
      { type: 'flyer', hp: 150, count: 2 },
    ])
  })

  test('is idempotent and always yields at least one wave', () => {
    const once = normalizeLevel({ waves: [] })
    expect(once.waves).toHaveLength(1)
    expect(normalizeLevel(once)).toEqual(once)
    const n = normalizeLevel(TRAINING_LEVEL)
    expect(normalizeLevel(n)).toEqual(n)
  })

  test('builtin training level is valid: 5 waves, no boss', () => {
    const n = normalizeLevel(TRAINING_LEVEL)
    expect(n.waves).toHaveLength(5)
    expect(n.boss).toBeNull()
    expect(n.name).toBe('Entraînement')
  })

  test('stepTicks / step produce the same result', () => {
    const a = step(createGame(TRAINING_LEVEL, 8), 5000).state
    const b = stepTicks(createGame(TRAINING_LEVEL, 8), 300).state
    expect(a.tick).toBe(300)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('cloneState (copie profonde à la main, appelée à chaque frame)', () => {
  test('égale à l’aller-retour JSON, mais sans aucune référence partagée', () => {
    const lvl = { ...TRAINING_LEVEL, boss: { hp: 500 }, robotBonuses: { laser: 20 } }
    let s = createGame(lvl, 7)
    s = placeRobot(s, 'generator', 0, 0).state
    s = step(s, 22000).state
    s = placeRobot(s, 'laser', 2, 1).state
    s = step(s, 5000).state
    expect(s.robots.length).toBeGreaterThan(0)
    expect(s.aliens.length + s.pending.length).toBeGreaterThan(0)
    const c = cloneState(s)
    expect(c).toEqual(JSON.parse(JSON.stringify(s)))
    expect(c).not.toBe(s)
    expect(c.level).not.toBe(s.level)
    expect(c.level.waves[0]).not.toBe(s.level.waves[0])
    expect(c.level.waves[0].aliens[0]).not.toBe(s.level.waves[0].aliens[0])
    expect(c.level.robotBonuses).not.toBe(s.level.robotBonuses)
    expect(c.level.boss).not.toBe(s.level.boss)
    expect(c.cooldownUntil).not.toBe(s.cooldownUntil)
    expect(c.robots[0]).not.toBe(s.robots[0])
    for (const a of s.aliens) expect(c.aliens.find((x) => x.id === a.id)).not.toBe(a)
    if (s.pending.length) expect(c.pending[0]).not.toBe(s.pending[0])
    // modifier la copie ne touche pas l'original
    const before = JSON.stringify(s)
    c.robots[0].hp = -1
    c.level.waves[0].aliens[0].count = 99
    c.cooldownUntil.laser = 12345
    expect(JSON.stringify(s)).toBe(before)
  })

  test('niveau sans boss : boss reste null', () => {
    const s = createGame(TRAINING_LEVEL, 1)
    expect(s.level.boss).toBeNull()
    expect(cloneState(s).level.boss).toBeNull()
  })
})

describe('courbe de difficulté : plafond de Tanks par vague', () => {
  test('normalizeLevel plafonne un groupe de Tanks à maxTanksPerGroup, pas les autres types', () => {
    const lvl = normalizeLevel({
      waves: [
        { aliens: [{ type: 'tank', hp: 300, count: 12 }] },
        { aliens: [{ type: 'rapide', hp: 100, count: 12 }] },
        { aliens: [{ type: 'tank', hp: 300, count: 3 }] },
      ],
    })
    expect(lvl.waves[0].aliens[0].count).toBe(GAME_CONFIG.waves.maxTanksPerGroup)
    expect(lvl.waves[1].aliens[0].count).toBe(12)
    expect(lvl.waves[2].aliens[0].count).toBe(3)
    expect(normalizeLevel(lvl)).toEqual(lvl) // idempotent
  })
})
