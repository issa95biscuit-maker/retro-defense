import { describe, expect, it } from '@jest/globals'
import { addAlien, createGame, placeRobot, setPaused, setSpeed, stepTicks } from './engine'
import { TRAINING_LEVEL } from './levels'
import { aliensLeft, hudKey, hudKeyFor, snapshot } from './hud'
import type { GameState } from './types'

const same = (s: GameState) => {
  for (const c of [false, true])
    for (const sp of [false, true]) expect(hudKeyFor(s, c, sp)).toBe(hudKey(snapshot(s, c, sp)))
}

describe('hudKeyFor', () => {
  it('matches hudKey(snapshot()) through a whole game', () => {
    let s = createGame(TRAINING_LEVEL, 7)
    same(s)
    s = placeRobot(s, 'generator', 0, 0).state
    same(s)
    s = placeRobot(s, 'laser', 2, 1).state
    s = setSpeed(s, 2)
    same(s)
    for (let i = 0; i < 400 && s.status === 'playing'; i++) {
      s = stepTicks(s, 15).state
      same(s)
    }
    same(setPaused(s, true))
  })
  it('sees a boss on the field', () => {
    const s = addAlien(createGame(TRAINING_LEVEL, 1), { type: 'boss', lane: 1 })
    expect(snapshot(s, false, false).bossOnField).toBe(true)
    same(s)
  })
  it('counts aliens left (field + pending), without changing the game', () => {
    let s = createGame(TRAINING_LEVEL, 3)
    expect(aliensLeft(s)).toBe(0)
    const total = TRAINING_LEVEL.waves[0].aliens.reduce((n, g) => n + g.count, 0)
    while (s.wavesStarted === 0) s = stepTicks(s, 15).state
    expect(snapshot(s, false, false).aliensLeft).toBe(s.aliens.length + s.pending.length)
    expect(aliensLeft(s)).toBeGreaterThanOrEqual(total)
    const before = JSON.stringify(s)
    aliensLeft(s)
    expect(JSON.stringify(s)).toBe(before)
    s = addAlien(s, { type: 'fast', lane: 0 })
    expect(snapshot(s, false, false).aliensLeft).toBe(s.aliens.length + s.pending.length)
    same(s)
  })
})
