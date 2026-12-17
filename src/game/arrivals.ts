import { GAME_CONFIG } from './config'
import { nextRandom } from './rng'
import type { GameConfig, GameState } from './types'

/**
 * Annonce des arrivées d'aliens (PUR, lecture seule) : prédit dans quel couloir chaque prochain alien va apparaître,
 * pour dessiner une flèche d'alerte un peu avant son arrivée.
 *
 * Le moteur tire le couloir au hasard au moment de l'apparition (`tickSpawns` : un tirage `randInt(lanes)` par alien,
 * dans l'ordre de `pending`), et c'est le SEUL usage de `state.rngState`. On rejoue donc ces tirages sur une COPIE locale
 * de la graine, dans le même ordre — y compris les aliens de la prochaine vague si elle démarre dans la fenêtre
 * (même calcul d'horaires et même tri stable que `tickWaves`). L'état n'est jamais modifié : la suite RNG, les parties
 * et le score sont identiques (prouvé par src/game/arrivals.test.ts).
 */

/** Fenêtre d'annonce par défaut : 2 s de jeu avant l'apparition. */
export const ARRIVAL_WARNING_SEC = 2

/**
 * Appelle `cb(atTick, lane)` pour chaque alien qui apparaîtra au plus tard à `tick + lookaheadTicks`, dans l'ordre exact
 * d'apparition. Ne fait rien hors partie en cours. Retourne le nombre d'aliens annoncés.
 */
export function forEachUpcomingSpawn(
  state: GameState,
  lookaheadTicks: number,
  cb: (atTick: number, lane: number) => void,
  cfg: GameConfig = GAME_CONFIG,
): number {
  if (state.status !== 'playing' || !(lookaheadTicks > 0)) return 0
  const lanes = cfg.grid.lanes
  let limit = state.tick + lookaheadTicks

  // Prochaine vague dans la fenêtre : on reconstitue ses horaires comme tickWaves (sans rien créer dans l'état).
  const total = state.level.waves.length
  let waveStart = -1
  let listCount = 0
  let spread = 0
  let bossAt = -1
  if (state.wavesStarted < total) {
    const interval = Math.round(state.level.waveIntervalSec * cfg.tickRate)
    const start = Math.max(state.nextWaveTick, state.tick + 1)
    if (start <= limit) {
      waveStart = start
      spread = Math.floor(interval * cfg.waves.spawnSpreadFraction)
      for (const g of state.level.waves[state.wavesStarted].aliens) listCount += g.count
      if (state.wavesStarted === total - 1 && state.level.boss) {
        bossAt = start + Math.round(cfg.waves.bossSpawnDelaySec * cfg.tickRate)
      }
      // la vague d'après pourrait encore réordonner : on ne prédit pas au-delà de son départ
      if (state.wavesStarted + 1 < total) limit = Math.min(limit, start + interval)
    } else {
      // tout alien prévu après le départ de la prochaine vague pourrait passer derrière les siens
      limit = Math.min(limit, state.nextWaveTick)
    }
  }

  let rng = state.rngState
  let pi = 0 // pending existants (déjà triés)
  let li = 0 // aliens de la vague à venir
  let bossLeft = bossAt >= 0
  let n = 0
  for (;;) {
    // même ordre que le tri stable du moteur : pending existants, puis la liste de la vague, puis le boss
    let at = Infinity
    let src = -1
    if (pi < state.pending.length) {
      at = state.pending[pi].atTick
      src = 0
    }
    if (li < listCount) {
      const t = waveStart + Math.floor((li * spread) / listCount)
      if (t < at) {
        at = t
        src = 1
      }
    }
    if (bossLeft && bossAt < at) {
      at = bossAt
      src = 2
    }
    if (src < 0 || at > limit) break
    if (src === 0) pi++
    else if (src === 1) li++
    else bossLeft = false
    const [v, next] = nextRandom(rng)
    rng = next
    cb(Math.max(at, state.tick + 1), Math.min(Math.floor(v * lanes), lanes - 1))
    n++
  }
  return n
}

/**
 * Remplit `out` (une case par couloir) avec l'intensité de l'alerte : 0 = rien d'annoncé, sinon de ~0 (loin) à 1
 * (apparition imminente), selon l'alien le plus proche du couloir. Retourne le nombre de couloirs signalés.
 */
export function upcomingSpawnLanes(
  state: GameState,
  out: Float32Array,
  lookaheadTicks: number = ARRIVAL_WARNING_SEC * GAME_CONFIG.tickRate,
  cfg: GameConfig = GAME_CONFIG,
): number {
  out.fill(0)
  let lanes = 0
  forEachUpcomingSpawn(
    state,
    lookaheadTicks,
    (at, lane) => {
      if (lane >= out.length) return
      const k = Math.min(Math.max(1 - (at - state.tick - 1) / lookaheadTicks, 0.05), 1)
      if (out[lane] === 0) lanes++
      if (k > out[lane]) out[lane] = k
    },
    cfg,
  )
  return lanes
}
