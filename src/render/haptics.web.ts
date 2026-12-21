import { getSettings } from '@/src/settings'
import { createHapticGate, type GatedHaptic } from './hapticGate'

/** Web : Vibration API si le navigateur l'expose, sinon silence. Jamais d'erreur. */
function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    // pas de vibreur
  }
}

const safe = (pattern: number | number[]) => {
  if (!getSettings().haptics) return
  vibrate(pattern)
}

const gate = createHapticGate()
const gated = (kind: GatedHaptic, pattern: number | number[]) => {
  if (!getSettings().haptics || !gate(kind, Date.now())) return
  safe(pattern)
}

export const haptic = {
  tap: () => gated('tap', 8),
  placed: () => gated('placed', 12),
  killed: () => gated('killed', 8),
  robotDestroyed: () => safe(24),
  boss: () => safe([12, 40, 12]),
  victory: () => safe([10, 30, 10, 30, 18]),
  defeat: () => safe([30, 40, 30]),
  denied: () => safe(16),
  hit: () => gated('hit', 14),
  breach: () => safe(20),
  test: () => safe(16),
}
