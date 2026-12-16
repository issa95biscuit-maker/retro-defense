import { describe, expect, test } from '@jest/globals'
import { HAPTIC_MIN_GAP_MS, createHapticGate } from './hapticGate'

describe('haptic gate', () => {
  test('a burst of kills vibrates at most once per gap', () => {
    const gate = createHapticGate()
    const gap = HAPTIC_MIN_GAP_MS.killed
    expect(gate('killed', 1000)).toBe(true)
    expect(gate('killed', 1000 + gap - 1)).toBe(false)
    expect(gate('killed', 1000 + gap)).toBe(true)
  })

  test('each kind has its own timer', () => {
    const gate = createHapticGate()
    expect(gate('killed', 500)).toBe(true)
    expect(gate('placed', 500)).toBe(true)
    expect(gate('hit', 501)).toBe(true)
    expect(gate('placed', 510)).toBe(false)
  })
})
