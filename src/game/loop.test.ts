import { describe, expect, test } from '@jest/globals'
import { createGame, placeRobot, setPaused, step } from './engine'
import { TRAINING_LEVEL } from './levels'
import { A11Y_REFRESH_MS, createLoopRunner, type LoopRunnerDeps } from './loop'
import type { GameEvent, GameState } from './types'
import type { Hud } from './hud'

function makeHarness(overrides: Partial<LoopRunnerDeps<'high' | 'low'>> = {}) {
  let state: GameState = createGame(TRAINING_LEVEL, 1)
  let cockpitOpen = false
  let cockpitUsed = false
  let speedUsed = false
  let quality: 'high' | 'low' = 'high'
  const dts: number[] = []
  const eventsSeen: { events: readonly GameEvent[]; now: number }[] = []
  const draws: { now: number; quality: 'high' | 'low' }[] = []
  const qualityChanges: ('high' | 'low')[] = []
  const labels: string[] = []
  const huds: Hud[] = []
  const cleared: { wave: number; now: number }[] = []
  const finished: GameState[] = []
  let shoots = 0
  let impacts = 0

  const deps: LoopRunnerDeps<'high' | 'low'> = {
    maxFrameMs: 250,
    initialQuality: quality,
    getState: () => state,
    setState: (next) => {
      state = next
    },
    isCockpitOpen: () => cockpitOpen,
    isCockpitUsed: () => cockpitUsed,
    isSpeedUsed: () => speedUsed,
    getQuality: () => quality,
    onQualityChange: (q) => qualityChanges.push(q),
    onEvents: (events, now) => eventsSeen.push({ events, now }),
    onShoot: () => {
      shoots += 1
    },
    onImpact: () => {
      impacts += 1
    },
    onFinish: (s) => finished.push(s),
    onDraw: (_s, now, q) => draws.push({ now, quality: q }),
    onBoardLabel: (l) => labels.push(l),
    onHud: (h) => huds.push(h),
    onWaveCleared: (wave, now) => cleared.push({ wave, now }),
    stepFn: (s, dt) => {
      dts.push(dt)
      return step(s, dt)
    },
    ...overrides,
  }

  const tick = createLoopRunner(deps)
  return {
    tick,
    getState: () => state,
    setState: (next: GameState) => {
      state = next
    },
    setCockpitOpen: (v: boolean) => {
      cockpitOpen = v
    },
    setCockpitUsed: (v: boolean) => {
      cockpitUsed = v
    },
    setSpeedUsed: (v: boolean) => {
      speedUsed = v
    },
    setQuality: (q: 'high' | 'low') => {
      quality = q
    },
    dts,
    eventsSeen,
    draws,
    qualityChanges,
    labels,
    huds,
    cleared,
    finished,
    getShoots: () => shoots,
    getImpacts: () => impacts,
  }
}

describe('createLoopRunner', () => {
  test('première frame ne simule pas (dt = 0) et borne dt à maxFrameMs', () => {
    const h = makeHarness()
    h.tick(1000)
    expect(h.dts).toEqual([])
    expect(h.draws).toHaveLength(1)
    expect(h.huds).toHaveLength(1)
    expect(h.labels).toHaveLength(1)

    h.tick(1016)
    expect(h.dts).toEqual([16])

    // retour d'arrière-plan : écart de 2000 ms bridé à 250 ms
    h.tick(3016)
    expect(h.dts).toEqual([16, 250])
  })

  test('en pause : pas de simulation, mais le dessin continue', () => {
    const h = makeHarness()
    h.setState(setPaused(h.getState(), true))
    h.tick(0)
    h.tick(100)
    expect(h.dts).toEqual([])
    expect(h.draws).toHaveLength(2)
  })

  test('cockpit ouvert : ni simulation ni dessin du plateau', () => {
    const h = makeHarness()
    h.setCockpitOpen(true)
    h.tick(0)
    h.tick(100)
    expect(h.dts).toEqual([])
    expect(h.draws).toEqual([])
  })

  test('détecte les changements de qualité graphique une seule fois', () => {
    const h = makeHarness()
    h.tick(0)
    h.tick(16)
    expect(h.qualityChanges).toEqual([])
    h.setQuality('low')
    h.tick(32)
    h.tick(48)
    expect(h.qualityChanges).toEqual(['low'])
    expect(h.draws[h.draws.length - 1].quality).toBe('low')
  })

  test('rafraîchit le résumé TalkBack au plus toutes les A11Y_REFRESH_MS ms et seulement si différent', () => {
    const h = makeHarness()
    h.tick(0)
    expect(h.labels).toHaveLength(1)
    h.tick(A11Y_REFRESH_MS - 1)
    expect(h.labels).toHaveLength(1)
    // même état -> pas de nouvelle émission même après 1 s
    h.setState(setPaused(h.getState(), true))
    h.tick(A11Y_REFRESH_MS + 10)
    expect(h.labels).toHaveLength(1)
    // ajout d'un robot -> résumé différent après la fenêtre suivante
    h.setState(setPaused(h.getState(), false))
    const placed = placeRobot(h.getState(), 'generator', 0, 0)
    expect(placed.ok).toBe(true)
    if (placed.ok) h.setState(placed.state)
    h.tick(A11Y_REFRESH_MS * 2 + 20)
    expect(h.labels).toHaveLength(2)
  })

  test('déclenche onFinish dès la fin de partie et garde un score identique à step()', () => {
    const h = makeHarness()
    let direct = createGame(TRAINING_LEVEL, 1)
    let now = 0
    h.tick(now)
    for (let i = 0; i < 600 && h.getState().status === 'playing'; i++) {
      now += 200
      h.tick(now)
      direct = step(direct, 200).state
    }
    expect(h.getState().status).toBe(direct.status)
    expect(h.getState().score).toBe(direct.score)
    if (direct.status !== 'playing') {
      expect(h.finished).toHaveLength(1)
    }
  })

  test('n’appelle onWaveCleared qu’une seule fois par vague repoussée', () => {
    const h = makeHarness()
    // prépare un état entre deux vagues : vague 1 lancée, 0 alien vivant, vague 2 en attente
    const s = h.getState()
    const betweenWaves: GameState = {
      ...s,
      wavesStarted: 1,
      aliens: [],
      pending: [],
    }
    h.setState(betweenWaves)
    h.tick(0)
    expect(h.cleared).toEqual([{ wave: 1, now: 0 }])
    // changement de HUD (vitesse) sur la même vague -> pas de second toast
    h.setSpeedUsed(true)
    h.tick(16)
    expect(h.cleared).toEqual([{ wave: 1, now: 0 }])
  })
})
