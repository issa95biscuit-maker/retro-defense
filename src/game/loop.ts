import { step as defaultStep } from './engine'
import { hudKeyFor, snapshot, waveCleared, type Hud } from './hud'
import type { GameEvent, GameState } from './types'
import { boardA11yLabel, newAlienDamageSteps, newLaserLocks } from './view'

/** Intervalle minimal entre deux mises à jour du résumé TalkBack de la grille. */
export const A11Y_REFRESH_MS = 1000

export interface LoopRunnerDeps<Q extends string = string> {
  /** Pas maximal simulé sur une frame (ms), évite les sauts après un gel ou retour d'arrière-plan. */
  maxFrameMs: number
  initialQuality: Q
  getState: () => GameState
  setState: (next: GameState) => void
  isCockpitOpen: () => boolean
  isCockpitUsed: () => boolean
  isSpeedUsed: () => boolean
  getQuality: () => Q
  onQualityChange: (quality: Q) => void
  onEvents: (events: readonly GameEvent[], now: number) => void
  onShoot: () => void
  onImpact: () => void
  onFinish: (state: GameState) => void
  onDraw: (state: GameState, now: number, quality: Q) => void
  onBoardLabel: (label: string) => void
  onHud: (hud: Hud) => void
  onWaveCleared: (wave: number, now: number) => void
  /** Surcharge optionnelle pour les tests (par défaut : step du moteur). */
  stepFn?: typeof defaultStep
}

/**
 * Orchestrateur pur d'une frame de boucle de jeu : pas borné, événements, sons dérivés,
 * synchro qualité, rendu, résumé TalkBack (1 Hz) et déduplication du HUD.
 * Aucun effet sur le score : délègue intégralement la simulation à step().
 */
export function createLoopRunner<Q extends string>(deps: LoopRunnerDeps<Q>) {
  const stepFn = deps.stepFn ?? defaultStep
  let last = -1
  let key = ''
  let a11yAt = -Infinity
  let a11yLabel = ''
  let quality = deps.initialQuality
  const laserLocks = new Map<number, number>()
  const damageSteps = new Map<number, number>()
  let clearedToasted = 0

  return function tick(now: number): void {
    const dt = last < 0 ? 0 : Math.min(Math.max(0, now - last), deps.maxFrameMs)
    last = now
    let s = deps.getState()
    if (!deps.isCockpitOpen()) {
      if (s.status === 'playing' && !s.paused && dt > 0) {
        const r = stepFn(s, dt)
        s = r.state
        deps.setState(s)
        if (r.events.length) deps.onEvents(r.events, now)
        if (newLaserLocks(s, laserLocks) > 0) deps.onShoot()
        if (newAlienDamageSteps(s, damageSteps) > 0) deps.onImpact()
        if (s.status !== 'playing') deps.onFinish(s)
      }
      const q = deps.getQuality()
      if (q !== quality) {
        quality = q
        deps.onQualityChange(q)
      }
      deps.onDraw(s, now, quality)
    }
    // résumé TalkBack de la grille : recalculé au plus 1 fois par seconde, état React seulement s'il change
    if (now - a11yAt >= A11Y_REFRESH_MS) {
      a11yAt = now
      const lbl = boardA11yLabel(s)
      if (lbl !== a11yLabel) {
        a11yLabel = lbl
        deps.onBoardLabel(lbl)
      }
    }
    const cockpitUsed = deps.isCockpitUsed()
    const speedUsed = deps.isSpeedUsed()
    const k = hudKeyFor(s, cockpitUsed, speedUsed)
    if (k !== key) {
      key = k
      const h = snapshot(s, cockpitUsed, speedUsed)
      deps.onHud(h)
      // vague repoussée : petit message une seule fois, pendant le calme avant la suivante (affichage seulement)
      if (waveCleared(h) && h.wave !== clearedToasted) {
        clearedToasted = h.wave
        deps.onWaveCleared(h.wave, now)
      }
    }
  }
}
