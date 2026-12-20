import { describe, expect, test } from '@jest/globals'
import {
  COCKPIT_CONFIG,
  CockpitAlien,
  CockpitConfig,
  CockpitState,
  GAME_CONFIG,
  TRAINING_LEVEL,
  activeCount,
  alienSize,
  applyCockpitResult,
  cockpitCountdown,
  cockpitPauseOnAppState,
  cockpitTogglePause,
  cockpitIntensity,
  cockpitResult,
  createCockpit,
  createGame,
  isCockpitOver,
  projectX,
  projectY,
  stepCockpit,
  tapCockpit,
} from './index'

const C = COCKPIT_CONFIG
/** Config with no random spawn (first spawn far in the future) to hand-build scenarios. */
const NO_SPAWN: CockpitConfig = { ...C, spawn: { ...C.spawn, firstSpawnDelaySec: 1000 } }

function put(s: CockpitState, i: number, p: Partial<CockpitAlien>): CockpitAlien {
  Object.assign(s.pool[i], { active: true, kind: 'drone', wx: 0, wy: 0, z: 0.5, speed: 0.1, hp: 1 }, p)
  return s.pool[i]
}

describe('depth and size', () => {
  test('size = baseSize / (z + 0.2)', () => {
    expect(alienSize(1)).toBeCloseTo(C.baseSize / 1.2, 12)
    expect(alienSize(0.5)).toBeCloseTo(C.baseSize / 0.7, 12)
    expect(alienSize(0)).toBeCloseTo(C.baseSize / 0.2, 12)
    expect(alienSize(0)).toBeCloseTo(5 * C.baseSize, 12)
  })
  test('size grows monotonically as z decreases; mothership is bigger', () => {
    let prev = 0
    for (let z = 1; z >= 0; z -= 0.1) {
      const s = alienSize(z)
      expect(s).toBeGreaterThan(prev)
      prev = s
    }
    expect(alienSize(0.5, 'mothership')).toBeCloseTo(alienSize(0.5) * C.mothership.sizeScale, 12)
  })
  test('x / y are projected toward the center / horizon when far', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    const a = put(s, 0, { wx: 0.4, wy: 0.2, z: 0 })
    expect(projectX(a)).toBeCloseTo(0.9, 12)
    expect(projectY(a)).toBeCloseTo(C.horizonY + 0.2, 12)
    a.z = 1
    expect(projectX(a)).toBeCloseTo(0.5 + 0.4 * (1 - C.convergence), 12)
    expect(Math.abs(projectX(a) - 0.5)).toBeLessThan(0.4)
  })
})

describe('tap / hit-test', () => {
  test('hit: +30 points, alien removed, hit event', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    const a = put(s, 3, { wx: 0.2, wy: 0.1, z: 0.4 })
    const ev = tapCockpit(s, projectX(a), projectY(a), NO_SPAWN)
    expect(ev).toEqual([expect.objectContaining({ type: 'hit', slot: 3, points: 30 })])
    expect(s.points).toBe(30)
    expect(s.hits).toBe(1)
    expect(s.misses).toBe(0)
    expect(a.active).toBe(false)
    expect(activeCount(s)).toBe(0)
  })

  test('uses the current size: edge of the circle hits, outside misses; closer = bigger target', () => {
    const s = createCockpit(1, { aspect: 2 }, NO_SPAWN)
    const a = put(s, 0, { z: 0.8 })
    const r = Math.max(alienSize(0.8) * 0.5 * C.hitRadiusScale, C.minHitRadius)
    const cy = projectY(a)
    // vertical offset inside / outside
    expect(tapCockpit(s, 0.5, cy + r * 0.99, NO_SPAWN)[0].type).toBe('hit')
    put(s, 0, { z: 0.8 })
    expect(tapCockpit(s, 0.5, cy + r * 1.01, NO_SPAWN)[0].type).toBe('miss')
    // x uses the aspect ratio: dx*aspect
    put(s, 0, { z: 0.8 })
    expect(tapCockpit(s, 0.5 + (r * 0.99) / 2, cy, NO_SPAWN)[0].type).toBe('hit')
    put(s, 0, { z: 0.8 })
    expect(tapCockpit(s, 0.5 + (r * 1.01) / 2, cy, NO_SPAWN)[0].type).toBe('miss')
    // same offset hits when the alien is close (bigger) but misses when far
    const far = put(s, 1, { z: 1, wx: 0 })
    const offset = alienSize(0.1) * 0.5 * 1.2
    expect(tapCockpit(s, 0.5, projectY(far) + offset, NO_SPAWN)[0].type).toBe('miss')
    far.active = false
    const near = put(s, 1, { z: 0.1, wx: 0 })
    expect(tapCockpit(s, 0.5, projectY(near) + offset, NO_SPAWN)[0].type).toBe('hit')
  })

  test('miss counts and gives no points', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    put(s, 0, { wx: 0.4, z: 0.5 })
    const ev = tapCockpit(s, 0.05, 0.95, NO_SPAWN)
    expect(ev).toEqual([{ type: 'miss', x: 0.05, y: 0.95 }])
    expect(s.misses).toBe(1)
    expect(s.points).toBe(0)
    expect(activeCount(s)).toBe(1)
  })

  test('overlapping aliens: the nearest one (smallest z) is hit, one per tap', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    put(s, 0, { z: 0.9 })
    put(s, 1, { z: 0.3 })
    put(s, 2, { z: 0.6 })
    const ev = tapCockpit(s, projectX(s.pool[1]), projectY(s.pool[1]), NO_SPAWN)
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ type: 'hit', slot: 1 })
    expect(activeCount(s)).toBe(2)
  })

  test('invalid coordinates are ignored', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    expect(tapCockpit(s, NaN, 0.5, NO_SPAWN)).toEqual([])
    expect(s.misses).toBe(0)
  })
})

describe('breach z = 0', () => {
  test('an alien reaching z = 0 costs 10 energy and frees its slot', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    put(s, 0, { z: 0.02, speed: 0.6 }) // 0.01 per tick => 2 ticks
    expect(stepCockpit(s, 1000 / 60, NO_SPAWN)).toEqual([])
    expect(s.energyPenalty).toBe(0)
    const ev = stepCockpit(s, 1000 / 60, NO_SPAWN)
    expect(ev).toEqual([{ type: 'breach', slot: 0, penalty: 10 }])
    expect(s.energyPenalty).toBe(10)
    expect(s.pool[0].active).toBe(false)
  })

  test('penalties accumulate: two aliens => 20', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    put(s, 0, { z: 0.01, speed: 1 })
    put(s, 5, { z: 0.01, speed: 1 })
    stepCockpit(s, 100, NO_SPAWN)
    expect(s.energyPenalty).toBe(20)
    expect(cockpitResult(s).energyPenalty).toBe(20)
  })

  test('aliens approach at their speed (z units per second)', () => {
    const s = createCockpit(1, {}, NO_SPAWN)
    const a = put(s, 0, { z: 1, speed: 0.25 })
    stepCockpit(s, 2000, NO_SPAWN)
    expect(a.z).toBeCloseTo(0.5, 9)
  })
})

describe('pool', () => {
  const TINY: CockpitConfig = {
    ...C,
    poolSize: 3,
    spawn: { ...C.spawn, intervalSec: 0.05, jitter: 0 },
    zSpeed: { base: 0.02, jitter: 0 },
  }
  test('fixed size, slots reused (same objects), never grows, spawn waits when full', () => {
    const s = createCockpit(5, {}, TINY)
    const poolRef = s.pool
    const refs = s.pool.slice()
    let maxActive = 0
    for (let i = 0; i < 400; i++) {
      stepCockpit(s, 1000 / 60, TINY)
      maxActive = Math.max(maxActive, activeCount(s))
      expect(s.pool.length).toBe(3)
    }
    expect(maxActive).toBe(3)
    expect(s.pool).toBe(poolRef)
    s.pool.forEach((slot, i) => expect(slot).toBe(refs[i]))
    expect(s.spawned).toBe(3) // slow aliens never leave: no more spawns possible
  })

  test('a freed slot is reused by the next spawn', () => {
    const s = createCockpit(5, {}, TINY)
    stepCockpit(s, 1000, TINY)
    expect(activeCount(s)).toBe(3)
    const target = s.pool[1]
    tapCockpit(s, projectX(target, TINY), projectY(target, TINY), TINY)
    expect(target.active).toBe(false)
    stepCockpit(s, 200, TINY)
    expect(target.active).toBe(true) // same object, re-activated
    expect(s.pool.length).toBe(3)
    expect(s.spawned).toBe(4)
  })

  test('default pool is large enough: spawn rate x approach time stays far below the pool size', () => {
    const s = createCockpit(9)
    let max = 0
    for (let i = 0; i < 900; i++) {
      stepCockpit(s, 1000 / 60)
      max = Math.max(max, activeCount(s))
    }
    expect(max).toBeLessThan(C.poolSize)
    expect(s.pool.length).toBe(C.poolSize)
  })
})

describe('session', () => {
  test('lasts 15 s (900 ticks), then end event with the result, then frozen', () => {
    const s = createCockpit(2)
    const ev1 = stepCockpit(s, 14_999)
    expect(isCockpitOver(s)).toBe(false)
    expect(ev1.some((e) => e.type === 'end')).toBe(false)
    expect(s.tick).toBe(899)
    const ev2 = stepCockpit(s, 17)
    expect(isCockpitOver(s)).toBe(true)
    expect(s.tick).toBe(900)
    const end = ev2.find((e) => e.type === 'end')
    expect(end).toBeDefined()
    expect(end && end.type === 'end' && end.result).toEqual({
      points: 0,
      hits: 0,
      misses: 0,
      energyPenalty: s.energyPenalty,
      bossHits: 0,
    })
    expect(stepCockpit(s, 5000)).toEqual([])
    expect(s.tick).toBe(900)
    expect(tapCockpit(s, 0.5, 0.5)).toEqual([])
    expect(s.misses).toBe(0)
  })

  test('frame slicing does not matter; bad dt ignored', () => {
    const a = createCockpit(3)
    const b = createCockpit(3)
    stepCockpit(a, 5000)
    for (let i = 0; i < 500; i++) stepCockpit(b, 10)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(stepCockpit(a, NaN)).toEqual([])
    expect(stepCockpit(a, -10)).toEqual([])
  })

  test('untouched session: aliens eventually breach and penalties add up (10 each)', () => {
    const s = createCockpit(4)
    stepCockpit(s, 15_000)
    expect(s.energyPenalty % 10).toBe(0)
    expect(s.energyPenalty).toBeGreaterThan(0)
    expect(s.points).toBe(0)
  })

  test('a perfect player (taps every alien right when it appears) gets 30 per hit', () => {
    const s = createCockpit(4)
    let hits = 0
    for (let i = 0; i < 900; i++) {
      stepCockpit(s, 1000 / 60)
      for (const a of s.pool) {
        if (a.active) {
          const ev = tapCockpit(s, projectX(a), projectY(a))
          if (ev[0]?.type === 'hit') hits++
        }
      }
    }
    expect(hits).toBeGreaterThan(10)
    expect(s.points).toBe(hits * 30)
    expect(s.energyPenalty).toBe(0)
    expect(s.hits).toBe(hits)
  })
})

describe('level-driven difficulty and mothership', () => {
  test('intensity grows with waves and boss, capped', () => {
    expect(cockpitIntensity(null)).toBe(1)
    expect(cockpitIntensity({ waves: 5 })).toBeCloseTo(1.2, 9)
    expect(cockpitIntensity({ waves: 5, boss: true })).toBeCloseTo(1.45, 9)
    expect(cockpitIntensity({ waves: [1, 2, 3, 4, 5] as unknown as { length: number } })).toBeCloseTo(1.2, 9)
    expect(cockpitIntensity({ waves: 1000, boss: true })).toBe(C.intensity.max)
  })
  test('boss level => more aliens spawned and faster approach', () => {
    const calm = createCockpit(7)
    const hard = createCockpit(7, { level: { waves: 12, boss: true } })
    expect(hard.spawnIntervalTicks).toBeLessThan(calm.spawnIntervalTicks)
    expect(hard.zSpeedMultiplier).toBeGreaterThan(calm.zSpeedMultiplier)
    stepCockpit(calm, 15_000)
    stepCockpit(hard, 15_000)
    expect(hard.spawned).toBeGreaterThan(calm.spawned)
  })
  test('works with a normalized level from the engine (waves array + boss)', () => {
    const g = createGame(TRAINING_LEVEL, 1)
    const s = createCockpit(1, { level: { waves: g.level.waves, boss: g.level.boss } })
    expect(s.zSpeedMultiplier).toBeCloseTo(1 + 0.5 * (cockpitIntensity({ waves: 5 }) - 1), 9)
  })

  test('mothership: appears once, big, each tap removes 1 HP, kill bonus', () => {
    const s = createCockpit(8, { mothership: true })
    stepCockpit(s, 1600) // spawnAt 1.5 s
    const m = s.pool.find((a) => a.active && a.kind === 'mothership') as CockpitAlien
    expect(m).toBeDefined()
    expect(m.hp).toBe(C.mothership.hp)
    for (const a of s.pool) if (a.kind === 'drone') a.active = false // nothing in front of it
    let total = 0
    for (let i = 0; i < C.mothership.hp; i++) {
      const ev = tapCockpit(s, projectX(m), projectY(m))
      expect(ev[0]).toMatchObject({ type: 'bossHit', hpLeft: C.mothership.hp - i - 1 })
      total += C.mothership.hitPoints
    }
    total += C.mothership.killBonus
    expect(m.active).toBe(false)
    expect(s.bossHits).toBe(C.mothership.hp)
    expect(s.points).toBe(total)
    stepCockpit(s, 3000)
    expect(s.pool.filter((a) => a.kind === 'mothership' && a.active)).toHaveLength(0) // does not respawn
  })
})

describe('determinism & serialization', () => {
  const play = (s: CockpitState, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      stepCockpit(s, 1000 / 60)
      if (s.tick % 7 === 0) {
        const a = s.pool.find((x) => x.active)
        if (a) tapCockpit(s, projectX(a), projectY(a))
        else tapCockpit(s, 0.1, 0.1)
      }
    }
  }
  test('same seed => identical; different seed => different', () => {
    const a = createCockpit(42)
    const b = createCockpit(42)
    const c = createCockpit(43)
    play(a, 900)
    play(b, 900)
    play(c, 900)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c))
  })
  test('JSON round trip mid-session continues identically', () => {
    const a = createCockpit(77, { level: { waves: 5, boss: true }, mothership: true })
    play(a, 400)
    const restored = JSON.parse(JSON.stringify(a)) as CockpitState
    expect(restored).toEqual(a)
    play(a, 500)
    play(restored, 500)
    expect(JSON.stringify(restored)).toBe(JSON.stringify(a))
    expect(isCockpitOver(a)).toBe(true)
  })
  test('state is JSON-safe', () => {
    const a = createCockpit(1)
    play(a, 300)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
  })
})

describe('back to the grid', () => {
  test('applyCockpitResult adds points to the score and removes energy (floored at 0)', () => {
    let g = createGame(TRAINING_LEVEL, 1)
    expect(g.energy).toBe(GAME_CONFIG.energy.start)
    g = applyCockpitResult(g, { points: 90, hits: 3, misses: 1, energyPenalty: 20, bossHits: 0 })
    expect(g.cockpitPoints).toBe(90)
    expect(g.energy).toBe(30)
    expect(g.score).toBe(30 + 90)
    g = applyCockpitResult(g, { points: 0, hits: 0, misses: 0, energyPenalty: 500, bossHits: 0 })
    expect(g.energy).toBe(0)
    expect(g.score).toBe(90)
  })
})

describe('cockpitCountdown (3-2-1 final, visuel)', () => {
  test('3, 2, 1 pendant les 3 dernières secondes seulement', () => {
    expect(cockpitCountdown(150)).toBeNull()
    expect(cockpitCountdown(31)).toBeNull()
    expect(cockpitCountdown(30)).toBe(3)
    expect(cockpitCountdown(21)).toBe(3)
    expect(cockpitCountdown(20)).toBe(2)
    expect(cockpitCountdown(11)).toBe(2)
    expect(cockpitCountdown(10)).toBe(1)
    expect(cockpitCountdown(1)).toBe(1)
  })

  test('rien à 0, en fin de session ou sur une valeur invalide', () => {
    expect(cockpitCountdown(0)).toBeNull()
    expect(cockpitCountdown(-5)).toBeNull()
    expect(cockpitCountdown(15, true)).toBeNull()
    expect(cockpitCountdown(Number.NaN)).toBeNull()
  })

  test('sur une vraie session : apparaît à 3 s de la fin, sans toucher au résultat', () => {
    const a = createCockpit(42, { level: { waves: 5, boss: false } })
    const b = createCockpit(42, { level: { waves: 5, boss: false } })
    const seen: number[] = []
    while (!a.over) {
      stepCockpit(a, 1000 / 60)
      stepCockpit(b, 1000 / 60)
      const left = Math.max(Math.ceil(((a.durationTicks - a.tick) / 60) * 10), 0)
      const c = cockpitCountdown(left, a.over)
      if (c !== null && seen[seen.length - 1] !== c) seen.push(c)
    }
    expect(seen).toEqual([3, 2, 1])
    expect(cockpitResult(a)).toEqual(cockpitResult(b))
  })
})

describe('cockpit pause (AppState & bouton)', () => {
  test('passe en pause hors premier plan, reste en pause au retour, jamais quand terminé', () => {
    expect(cockpitPauseOnAppState('background', false, false)).toBe(true)
    expect(cockpitPauseOnAppState('inactive', false, false)).toBe(true)
    expect(cockpitPauseOnAppState('active', true, false)).toBe(true)
    expect(cockpitPauseOnAppState('active', false, false)).toBe(false)
    expect(cockpitPauseOnAppState('background', false, true)).toBe(false)
    expect(cockpitPauseOnAppState('active', true, true)).toBe(false)
  })

  test('bascule pause/reprise tant que la session est en cours', () => {
    expect(cockpitTogglePause(false, false)).toBe(true)
    expect(cockpitTogglePause(true, false)).toBe(false)
    expect(cockpitTogglePause(false, true)).toBe(false)
    expect(cockpitTogglePause(true, true)).toBe(false)
  })

  test('une pause en milieu de session ne change pas le résultat final', () => {
    const continuous = createCockpit(42, { level: { waves: 5, boss: true }, mothership: true })
    const pausedRun = createCockpit(42, { level: { waves: 5, boss: true }, mothership: true })
    stepCockpit(continuous, 15_000)
    stepCockpit(pausedRun, 6_000)
    // pause : aucun appel à stepCockpit pendant l'arrêt
    stepCockpit(pausedRun, 9_000)
    expect(cockpitResult(pausedRun)).toEqual(cockpitResult(continuous))
  })
})
