import AsyncStorage from '@react-native-async-storage/async-storage'

import type { DailyLevel } from '@/src/game/level-types'

/**
 * Dernier niveau du jour reçu du proxy, gardé sur le téléphone (AsyncStorage).
 * Si le proxy est injoignable : le niveau d'aujourd'hui déjà reçu est rejoué tel quel,
 * celui d'hier est marqué « stale » (« Données d'hier ») ; plus ancien ou illisible : rien (Entraînement).
 * On ne fabrique aucune donnée : le niveau est restitué exactement comme le proxy l'a envoyé.
 */
const KEY = 'rd:daily-level:v1'

/** Même contrôle que la réponse du proxy : disponible, date AAAA-MM-JJ, au moins une vague. */
export function isUsableLevel(v: unknown): v is DailyLevel {
  if (!v || typeof v !== 'object') return false
  const l = v as Partial<DailyLevel>
  return (
    l.available === true &&
    typeof l.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(l.date) &&
    Array.isArray(l.waves) &&
    l.waves.length > 0
  )
}

/** Veille d'une date UTC AAAA-MM-JJ. */
export function previousUtcDay(day: string): string {
  const t = Date.parse(day + 'T00:00:00Z')
  if (!Number.isFinite(t)) return ''
  return new Date(t - 86_400_000).toISOString().slice(0, 10)
}

/** Choisit le niveau en cache utilisable aujourd'hui (pur, testé). */
export function pickCachedLevel(raw: string | null, today: string): DailyLevel | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isUsableLevel(parsed)) return null
  if (parsed.date === today) return parsed
  if (parsed.date === previousUtcDay(today)) return { ...parsed, stale: true }
  return null
}

/** Garde un niveau frais (non stale) ; ne lève jamais. */
export async function saveCachedLevel(level: DailyLevel): Promise<void> {
  if (level.stale || !isUsableLevel(level)) return
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(level))
  } catch {
    // stockage indisponible : pas de cache
  }
}

/** Niveau en cache pour aujourd'hui (ou hier marqué stale), sinon null ; ne lève jamais. */
export async function loadCachedLevel(today: string): Promise<DailyLevel | null> {
  try {
    return pickCachedLevel(await AsyncStorage.getItem(KEY), today)
  } catch {
    return null
  }
}
