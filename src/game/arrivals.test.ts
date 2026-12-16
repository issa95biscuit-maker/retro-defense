import { describe, expect, it } from '@jest/globals'
import { ARRIVAL_WARNING_SEC, forEachUpcomingSpawn, upcomingSpawnLanes } from './arrivals'
import { GAME_CONFIG } from './config'
import sample from './daily-level-sample.json'
import { createGame, stepTicks } from './engine'
import { fromDailyLevel } from './fromDailyLevel'
import type { DailyLevel } from './level-types'
import { TRAINING_LEVEL } from './levels'
import { put } from './test-helpers'
import type { GameState, LevelInput } from './types'

const LOOK = ARRIVAL_WARNING_SEC * GAME_CONFIG.tickRate

/** Défense solide posée d'office (lasers partout) pour jouer toutes les vagues jusqu'au boss. */
function fortified(level: LevelInput, seed: number): GameState {
  let s = createGame(level, seed)
  for (let lane = 0; lane < GAME_CONFIG.grid.lanes; lane++)
    for (let col = 0; col < 5; col++) s = put(s, 'laser', lane, col)
  return s
}

/** Joue tick par tick : relève les vraies apparitions et, à chaque tick, la prédiction. */
function playAndCompare(level: LevelInput, seed: number, look: number) {
  let s = fortified(level, seed)
  const actual: { at: number; lane: number }[] = []
  const predictions: { tick: number; list: { at: number; lane: number }[] }[] = []
  const seen = new Set<number>()
  let maxTicks = 20 * 60 * GAME_CONFIG.tickRate
  while (s.status === 'playing' && maxTicks-- > 0) {
    const list: { at: number; lane: number }[] = []
    forEachUpcomingSpawn(s, look, (at, lane) => list.push({ at, lane }))
    predictions.push({ tick: s.tick, list })
    s = stepTicks(s, 1).state
    for (const a of s.aliens) {
      if (seen.has(a.id)) continue
      seen.add(a.id)
      actual.push({ at: s.tick, lane: a.lane })
    }
  }
  return { s, actual, predictions }
}

const LEVELS: [string, LevelInput][] = [
  ['entraînement', TRAINING_LEVEL],
  ['niveau du jour (exemple)', fromDailyLevel(sample as unknown as DailyLevel)],
  ['entraînement + boss', { ...TRAINING_LEVEL, boss: { hp: 4000 } }],
]

describe('annonce des arrivées (flèche)', () => {
  for (const [name, level] of LEVELS) {
    for (const seed of [1, 7, 20261216]) {
      it(`prédit exactement chaque couloir d'apparition — ${name}, graine ${seed}`, () => {
        const { s, actual, predictions } = playAndCompare(level, seed, LOOK)
        expect(actual.length).toBeGreaterThan(10)
        let announced = 0
        for (const p of predictions) {
          const expected = actual.filter((a) => a.at > p.tick && a.at <= p.tick + LOOK)
          // tout ce qui est annoncé est exact et dans l'ordre ; on n'annonce rien qui n'arrive pas
          expect(p.list).toEqual(expected.slice(0, p.list.length))
          // on ne rate que ce qui suit le départ d'une vague encore inconnue (jamais dans la fenêtre normale)
          expect(p.list.length).toBe(expected.length)
          announced += p.list.length
        }
        expect(announced).toBeGreaterThan(0)
        expect(s.status).toBe('victory') // toutes les vagues (et le boss éventuel) ont été jouées
      })
    }
  }

  it("chaque alien est annoncé au moins une fois avant d'apparaître (sauf au tout premier tick)", () => {
    const { actual, predictions } = playAndCompare(TRAINING_LEVEL, 3, LOOK)
    for (const a of actual) {
      const warned = predictions.some((p) => p.tick < a.at && p.list.some((x) => x.at === a.at && x.lane === a.lane))
      expect(warned).toBe(true)
    }
  })

  it("ne modifie pas l'état : la partie et le score sont identiques avec ou sans prédiction", () => {
    const level = fromDailyLevel(sample as unknown as DailyLevel)
    let a = fortified(level, 42)
    let b = fortified(level, 42)
    const out = new Float32Array(GAME_CONFIG.grid.lanes)
    let guard = 20 * 60 * GAME_CONFIG.tickRate
    while (a.status === 'playing' && guard-- > 0) {
      const before = JSON.stringify(b)
      upcomingSpawnLanes(b, out)
      forEachUpcomingSpawn(b, 10 * LOOK, () => {})
      expect(JSON.stringify(b)).toBe(before)
      a = stepTicks(a, 1).state
      b = stepTicks(b, 1).state
    }
    expect(b).toEqual(a)
    expect(b.rngState).toBe(a.rngState)
    expect(b.score).toBe(a.score)
  })

  it('remplit les intensités par couloir (0 = rien, 1 = imminent) et ignore une partie finie', () => {
    let s = createGame(TRAINING_LEVEL, 5)
    const out = new Float32Array(GAME_CONFIG.grid.lanes)
    expect(upcomingSpawnLanes(s, out)).toBe(0) // 1re vague dans 20 s
    s = stepTicks(s, s.nextWaveTick - s.tick - 1).state // juste avant la 1re vague
    const lanes = upcomingSpawnLanes(s, out)
    expect(lanes).toBeGreaterThan(0)
    expect(Math.max(...out)).toBe(1)
    for (const k of out) expect(k >= 0 && k <= 1).toBe(true)
    expect(upcomingSpawnLanes({ ...s, status: 'defeat' }, out)).toBe(0)
    expect(Array.from(out)).toEqual([0, 0, 0, 0, 0])
    expect(forEachUpcomingSpawn(s, 0, () => {})).toBe(0)
  })
})
