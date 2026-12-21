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

/** Lit les meilleurs scores locaux. Ne lève jamais : sans stockage, renvoie NO_BEST. */
export async function loadBest(): Promise<BestScores> {
  try {
    return parseBest(await AsyncStorage.getItem(KEY))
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

/**
 * Premier lancement : tant qu'aucune partie d'Entraînement n'est terminée (et qu'aucun record n'existe),
 * l'accueil met « ENTRAÎNEMENT » en bouton principal avec « Commence ici ».
 */
const TRAINED_KEY = 'rd:trained:v1'

/** Pur : premier lancement si aucun Entraînement terminé et aucun record enregistré. */
export function isFirstRun(trainedRaw: string | null, bestRaw: string | null): boolean {
  if (trainedRaw === '1') return false
  const b = parseBest(bestRaw)
  return b.daily === null && b.training === null
}

/** Ne lève jamais : sans stockage, on considère que ce n'est pas un premier lancement (accueil habituel). */
export async function loadFirstRun(): Promise<boolean> {
  try {
    const [trained, best] = await Promise.all([AsyncStorage.getItem(TRAINED_KEY), AsyncStorage.getItem(KEY)])
    return isFirstRun(trained, best)
  } catch {
    return false
  }
}

export async function markTrainingDone(): Promise<void> {
  try {
    await AsyncStorage.setItem(TRAINED_KEY, '1')
  } catch {
    // reste non persisté
  }
}
