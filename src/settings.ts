import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * Réglages persistés (AsyncStorage). Lecture synchrone via getSettings() après loadSettings().
 * Ne lève jamais : en cas d'erreur de stockage, on garde les valeurs par défaut en mémoire.
 */
export interface Settings {
  haptics: boolean
}

const KEY = 'rd:settings:v1'
const DEFAULTS: Settings = { haptics: true }
let current: Settings = { ...DEFAULTS }
const listeners = new Set<(s: Settings) => void>()

export function getSettings(): Settings {
  return current
}

export function subscribeSettings(fn: (s: Settings) => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Settings>
      current = { haptics: typeof p.haptics === 'boolean' ? p.haptics : DEFAULTS.haptics }
      listeners.forEach((l) => l(current))
    }
  } catch {
    // défauts
  }
  return current
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  current = { ...current, ...patch }
  listeners.forEach((l) => l(current))
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // reste en mémoire
  }
}
