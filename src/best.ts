import AsyncStorage from '@react-native-async-storage/async-storage'

/** Meilleurs scores locaux (par mode). Ne lève jamais : sans stockage, aucun record n'est affiché. */
export type BestMode = 'daily' | 'training'
const KEY = 'rd:best:v1'

export interface BestScores {
  daily: number | null
  training: number | null
}
export const NO_BEST: BestScores = { daily: null, training: null }

const valid = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

export function parseBest(raw: string | null): BestScores {
  if (!raw) return { ...NO_BEST }
  try {
    const p = JSON.parse(raw) as Partial<Record<BestMode, unknown>>
    return { daily: valid(p.daily), training: valid(p.training) }
  } catch {
    return { ...NO_BEST }
  }
}

/** Nouveau record si le score dépasse strictement l'ancien (ou s'il n'y en avait pas et que le score est > 0). */
export function isNewBest(previous: number | null, score: number): boolean {
  if (!Number.isFinite(score) || score <= 0) return false
  return previous === null || score > previous
}

export interface BestUpdate {
  previous: number | null
  best: number
  isNew: boolean
}

export async function recordBest(mode: BestMode, score: number): Promise<BestUpdate> {
  let all: BestScores = { ...NO_BEST }
  try {
    all = parseBest(await AsyncStorage.getItem(KEY))
  } catch {
    // lecture impossible
  }
  const previous = all[mode]
  const isNew = isNewBest(previous, score)
  const best = isNew ? score : (previous ?? 0)
  if (isNew) {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify({ ...all, [mode]: best }))
    } catch {
      // reste non persisté
    }
  }
  return { previous, best, isNew }
}
