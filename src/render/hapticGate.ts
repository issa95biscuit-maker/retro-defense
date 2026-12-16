/**
 * Dosage des vibrations : un intervalle minimal par type évite les rafales (ex. plusieurs aliens
 * éliminés par les lasers dans la même seconde). Logique pure, testée sans expo-haptics.
 */
export const HAPTIC_MIN_GAP_MS = {
  killed: 120,
  placed: 60,
  hit: 80,
  tap: 40,
} as const satisfies Record<string, number>

export type GatedHaptic = keyof typeof HAPTIC_MIN_GAP_MS

/** Crée une porte : renvoie true si la vibration de ce type peut partir maintenant. */
export function createHapticGate(gaps: Record<GatedHaptic, number> = HAPTIC_MIN_GAP_MS) {
  const last: Partial<Record<GatedHaptic, number>> = {}
  return (kind: GatedHaptic, now: number): boolean => {
    const prev = last[kind]
    if (prev !== undefined && now - prev < gaps[kind]) return false
    last[kind] = now
    return true
  }
}
