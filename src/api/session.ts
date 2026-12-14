import type { DailyLevel } from '@/src/game/level-types'

/** Dernier niveau du jour chargé (l'accueil le récupère, l'écran de jeu le réutilise sans refaire d'appel). */
let current: DailyLevel | null = null

export function setDailyLevel(level: DailyLevel | null): void {
  current = level
}

export function getDailyLevel(): DailyLevel | null {
  return current
}
