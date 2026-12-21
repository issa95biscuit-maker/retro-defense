import { describe, expect, it } from '@jest/globals'
import { GAME_CONFIG } from './config'
import { stepTicks, createGame } from './engine'
import { TRAINING_LEVEL } from './levels'
import { quietGame } from './test-helpers'
import { BASE_THREAT_CELLS, baseThreatLanes } from './threat'
import type { Alien, GameState } from './types'

function alien(id: number, lane: number, x: number): Alien {
  return { id, type: 'fast', lane, x, hp: 10, maxHp: 10, skippedShieldId: null, skipDone: false }
}

describe('baseThreatLanes', () => {
  it('signale seulement les couloirs où un alien est à moins de 2 cases de la base, plus fort quand il est près', () => {
    const s: GameState = {
      ...quietGame(),
      aliens: [alien(1, 0, 3.5), alien(2, 1, 1.5), alien(3, 1, 0.4), alien(4, 3, 1.9)],
    }
    const out = new Float32Array(GAME_CONFIG.grid.lanes)
    expect(baseThreatLanes(s, out)).toBe(2)
    expect(out[0]).toBe(0)
    expect(out[1]).toBeCloseTo(1 - 0.4 / BASE_THREAT_CELLS, 5) // le plus proche du couloir gagne
    expect(out[2]).toBe(0)
    expect(out[3]).toBeGreaterThan(0)
    expect(out[3]).toBeLessThan(out[1])
    expect(out[4]).toBe(0)
  })

  it('ne signale rien hors partie et vide le tampon', () => {
    const s: GameState = { ...quietGame(), status: 'defeat', aliens: [alien(1, 2, 0.5)] }
    const out = new Float32Array(GAME_CONFIG.grid.lanes).fill(0.7)
    expect(baseThreatLanes(s, out)).toBe(0)
    expect(Array.from(out).every((v) => v === 0)).toBe(true)
  })

  it("avertit avant la défaite dans le couloir perdu, sans jamais modifier l'état", () => {
    let s = createGame(TRAINING_LEVEL, 7)
    const out = new Float32Array(GAME_CONFIG.grid.lanes)
    const warned = new Set<number>()
    let guard = 10 * 60 * GAME_CONFIG.tickRate
    while (s.status === 'playing' && guard-- > 0) {
      const before = JSON.stringify(s)
      baseThreatLanes(s, out)
      expect(JSON.stringify(s)).toBe(before)
      out.forEach((v, lane) => v > 0 && warned.add(lane))
      s = stepTicks(s, 1).state
    }
    expect(s.status).toBe('defeat')
    const lost = s.aliens.find((a) => a.x < 0)
    expect(lost).toBeDefined()
    expect(warned.has(lost!.lane)).toBe(true)
  })
})
