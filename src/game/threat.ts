import type { GameState } from './types'

/**
 * Alerte « base menacée » (PUR, lecture seule) : pour chaque couloir, à quel point l'alien le plus avancé est proche de
 * la ligne de défense (x = 0). Sert seulement à dessiner un avertissement sur le bord gauche : l'état n'est jamais
 * modifié, donc la partie et le score sont identiques (prouvé par src/game/threat.test.ts).
 */

/** Distance (en cases) à partir de laquelle un alien déclenche l'alerte. */
export const BASE_THREAT_CELLS = 2

/**
 * Remplit `out` (une case par couloir) : 0 = aucun alien à moins de `cells` cases de la base, sinon de ~0 (au bord de
 * la zone) à 1 (sur la ligne). Retourne le nombre de couloirs menacés. Ne signale rien hors partie en cours.
 */
export function baseThreatLanes(state: GameState, out: Float32Array, cells: number = BASE_THREAT_CELLS): number {
  out.fill(0)
  if (state.status !== 'playing' || cells <= 0) return 0
  let lanes = 0
  for (const a of state.aliens) {
    if (a.lane < 0 || a.lane >= out.length || a.x >= cells) continue
    const k = Math.min(Math.max(1 - Math.max(a.x, 0) / cells, 0.05), 1)
    if (out[a.lane] === 0) lanes++
    if (k > out[a.lane]) out[a.lane] = k
  }
  return lanes
}
