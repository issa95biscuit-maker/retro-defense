import { describe, expect, it } from '@jest/globals'
import { addAlien, createGame, placeRobot, setPaused, setSpeed, stepTicks } from './engine'
import { TRAINING_LEVEL } from './levels'
import {
  aliensLeft,
  hudKey,
  hudKeyFor,
  newlyReady,
  energyDeficit,
  energyProgress,
  pauseStats,
  pauseSummary,
  waveProgress,
  readyRobots,
  snapshot,
  alienBadge,
  cockpitButtonInfo,
  waveBarTone,
  waveCleared,
  waveTitle,
  type Hud,
  paletteItemState,
  endOverlayInfo,
  energyBarInfo,
  resultWaveRatio,
} from './hud'
import { GAME_CONFIG } from './config'
import type { GameState } from './types'

const same = (s: GameState) => {
  for (const c of [false, true])
    for (const sp of [false, true]) expect(hudKeyFor(s, c, sp)).toBe(hudKey(snapshot(s, c, sp)))
}

describe('hudKeyFor', () => {
  it('matches hudKey(snapshot()) through a whole game', () => {
    let s = createGame(TRAINING_LEVEL, 7)
    same(s)
    s = placeRobot(s, 'generator', 0, 0).state
    same(s)
    s = placeRobot(s, 'laser', 2, 1).state
    s = setSpeed(s, 2)
    same(s)
    for (let i = 0; i < 400 && s.status === 'playing'; i++) {
      s = stepTicks(s, 15).state
      same(s)
    }
    same(setPaused(s, true))
  })
  it('sees a boss on the field', () => {
    const s = addAlien(createGame(TRAINING_LEVEL, 1), { type: 'boss', lane: 1 })
    expect(snapshot(s, false, false).bossOnField).toBe(true)
    same(s)
  })
  it('counts aliens left (field + pending), without changing the game', () => {
    let s = createGame(TRAINING_LEVEL, 3)
    expect(aliensLeft(s)).toBe(0)
    const total = TRAINING_LEVEL.waves[0].aliens.reduce((n, g) => n + g.count, 0)
    while (s.wavesStarted === 0) s = stepTicks(s, 15).state
    expect(snapshot(s, false, false).aliensLeft).toBe(s.aliens.length + s.pending.length)
    expect(aliensLeft(s)).toBeGreaterThanOrEqual(total)
    const before = JSON.stringify(s)
    aliensLeft(s)
    expect(JSON.stringify(s)).toBe(before)
    s = addAlien(s, { type: 'fast', lane: 0 })
    expect(snapshot(s, false, false).aliensLeft).toBe(s.aliens.length + s.pending.length)
    same(s)
  })
})

describe('waveCleared / waveTitle', () => {
  const h = (p: Partial<Hud>) => ({
    wave: 1,
    totalWaves: 4,
    aliensLeft: 0,
    status: 'playing' as const,
    nextWaveSec: 12,
    ...p,
  })
  it('counts down to the next wave once the current one is cleared', () => {
    expect(waveCleared(h({}))).toBe(true)
    expect(waveTitle(h({}))).toBe('VAGUE 2/4 DANS 12 S')
  })
  it('keeps the usual titles otherwise', () => {
    expect(waveTitle(h({ wave: 0, nextWaveSec: 20 }))).toBe('1RE VAGUE DANS 20 S')
    expect(waveCleared(h({ aliensLeft: 3 }))).toBe(false)
    expect(waveTitle(h({ aliensLeft: 3 }))).toBe('VAGUE 1/4')
    expect(waveCleared(h({ wave: 4 }))).toBe(false) // dernière vague : la victoire suit
    expect(waveTitle(h({ wave: 4 }))).toBe('VAGUE 4/4')
    expect(waveCleared(h({ status: 'defeat' }))).toBe(false)
    expect(waveCleared(h({ wave: 0 }))).toBe(false)
  })
  it('is seen in a real game between two waves, and the HUD key ticks with the countdown', () => {
    let s = createGame(TRAINING_LEVEL, 5)
    while (s.wavesStarted === 0) s = stepTicks(s, 15).state
    s = { ...s, aliens: [], pending: [] } // vague vaincue
    const a = snapshot(s, false, false)
    expect(waveCleared(a)).toBe(true)
    expect(waveTitle(a)).toBe(`VAGUE 2/${TRAINING_LEVEL.waves.length} DANS ${a.nextWaveSec} S`)
    same(s)
    const later = stepTicks(s, 60).state
    expect(later.wavesStarted).toBe(1) // intervalle de 25 s : la vague 2 n'est pas encore là
    expect(snapshot(later, false, false).nextWaveSec).toBe(a.nextWaveSec - 1)
    expect(hudKeyFor(later, false, false)).not.toBe(hudKeyFor(s, false, false))
    same(later)
  })
})

describe('readyRobots / newlyReady', () => {
  it('un robot est prêt avec assez d énergie et sans recharge ; seul le passage non prêt → prêt est signalé', () => {
    const g = createGame(TRAINING_LEVEL)
    const base = snapshot(g, false, false)
    const cost = GAME_CONFIG.robots.laser.cost
    const poor: Hud = { ...base, energy: cost - 1, cooldown: { generator: 0, laser: 0, shield: 0 } }
    const rich: Hud = { ...poor, energy: cost }
    const cooling: Hud = { ...rich, cooldown: { ...rich.cooldown, laser: 5 } }
    expect(readyRobots(poor).laser).toBe(false)
    expect(readyRobots(rich).laser).toBe(true)
    expect(readyRobots(cooling).laser).toBe(false)
    expect(newlyReady(readyRobots(poor), readyRobots(rich), 'playing')).toContain('laser')
    expect(newlyReady(readyRobots(cooling), readyRobots(rich), 'playing')).toEqual(['laser'])
    expect(newlyReady(readyRobots(rich), readyRobots(rich), 'playing')).toEqual([])
    expect(newlyReady(readyRobots(rich), readyRobots(poor), 'playing')).toEqual([])
    expect(newlyReady(null, readyRobots(rich), 'playing')).toEqual([])
    expect(newlyReady(readyRobots(poor), readyRobots(rich), 'victory')).toEqual([])
  })
})

describe('pauseSummary', () => {
  it('résume la progression en préparation et en cours de vague', () => {
    expect(pauseSummary({ wave: 0, totalWaves: 5, score: 0, energy: 100 })).toBe('Préparation · Score 0 · ⚡ 100')
    expect(pauseSummary({ wave: 3, totalWaves: 6, score: 420, energy: 75 })).toBe('Vague 3/6 · Score 420 · ⚡ 75')
  })
})

describe('energyProgress / energyDeficit', () => {
  it('calcule la progression bornée 0..1 et le manque arrondi au-dessus', () => {
    expect(energyProgress(0, 100)).toBe(0)
    expect(energyProgress(-10, 100)).toBe(0)
    expect(energyProgress(75, 100)).toBe(0.75)
    expect(energyProgress(100, 100)).toBe(1)
    expect(energyProgress(250, 100)).toBe(1)
    expect(energyProgress(50, 0)).toBe(1)

    expect(energyDeficit(0, 100)).toBe(100)
    expect(energyDeficit(-5, 100)).toBe(100)
    expect(energyDeficit(75, 100)).toBe(25)
    expect(energyDeficit(75.2, 100)).toBe(25)
    expect(energyDeficit(100, 100)).toBe(0)
    expect(energyDeficit(150, 100)).toBe(0)
    expect(energyDeficit(10, 0)).toBe(0)
  })
})

describe('waveProgress / pauseStats', () => {
  it('calcule la progression des vagues bornée entre 0 et 1', () => {
    expect(waveProgress({ wave: 0, totalWaves: 5 })).toBe(0)
    expect(waveProgress({ wave: 2, totalWaves: 5 })).toBe(0.4)
    expect(waveProgress({ wave: 6, totalWaves: 5 })).toBe(1)
    expect(waveProgress({ wave: 1, totalWaves: 0 })).toBe(0)
  })

  it('construit les 4 cartes statistiques de la pause sans toucher au score', () => {
    const prep = pauseStats({ wave: 0, totalWaves: 4, score: 0, kills: 0, energy: 100 })
    expect(prep.map((s) => [s.id, s.value])).toEqual([
      ['wave', 'Prép.'],
      ['score', '0'],
      ['kills', '0'],
      ['energy', '⚡ 100'],
    ])
    const mid = pauseStats({ wave: 3, totalWaves: 6, score: 420, kills: 19, energy: 75 })
    expect(mid.map((s) => [s.id, s.value])).toEqual([
      ['wave', '3/6'],
      ['score', '420'],
      ['kills', '19'],
      ['energy', '⚡ 75'],
    ])
  })
})

describe('alienBadge / cockpitButtonInfo / waveBarTone', () => {
  it('retourne la pastille daltonien-safe pour chaque type d alien (proxy et moteur) et null si absent', () => {
    expect(alienBadge('rapide')).toEqual({ shape: '●', name: 'Rapide', colorKey: 'fast' })
    expect(alienBadge('fast')).toEqual({ shape: '●', name: 'Rapide', colorKey: 'fast' })
    expect(alienBadge('tank')).toEqual({ shape: '■', name: 'Tank', colorKey: 'tank' })
    expect(alienBadge('volant')).toEqual({ shape: '▲', name: 'Volant', colorKey: 'flyer' })
    expect(alienBadge('flyer')).toEqual({ shape: '▲', name: 'Volant', colorKey: 'flyer' })
    expect(alienBadge('boss')).toEqual({ shape: '◆', name: 'Boss', colorKey: 'boss' })
    expect(alienBadge(undefined)).toBeNull()
    expect(alienBadge('inconnu')).toBeNull()
  })

  it('reflète fidèlement l état du bouton Cockpit (verrouillé, prêt, en cours, utilisé)', () => {
    expect(cockpitButtonInfo({ ready: false, open: false, used: false })).toEqual({
      title: 'COCKPIT',
      accessibilityLabel: 'Cockpit : débloqué à la vague 2 ou à l’arrivée du boss',
    })
    expect(cockpitButtonInfo({ ready: true, open: false, used: false })).toEqual({
      title: 'COCKPIT',
      accessibilityLabel: 'Cockpit : mini-jeu de tir prêt, toucher pour lancer',
    })
    expect(cockpitButtonInfo({ ready: true, open: true, used: false })).toEqual({
      title: 'COCKPIT',
      accessibilityLabel: 'Cockpit : mini-jeu de tir en cours',
    })
    expect(cockpitButtonInfo({ ready: false, open: false, used: true })).toEqual({
      title: 'COCKPIT ✓',
      accessibilityLabel: 'Cockpit : déjà utilisé pour cette partie',
    })
  })

  it('choisit le ton de la jauge de vague (boss > vague repoussée > normal)', () => {
    const base = { wave: 2, totalWaves: 5, aliensLeft: 3, status: 'playing' as const, nextWaveSec: 10, bossOnField: false }
    expect(waveBarTone(base)).toBe('accent')
    expect(waveBarTone({ ...base, aliensLeft: 0 })).toBe('up')
    expect(waveBarTone({ ...base, aliensLeft: 0, bossOnField: true })).toBe('boss')
  })
})

describe('paletteItemState / energyBarInfo', () => {
  it('classe une carte de palette en prêt, énergie manquante ou recharge', () => {
    expect(paletteItemState({ energy: 100, cost: 100, cooldown: 0 })).toEqual({
      status: 'ready',
      deficit: 0,
      progress: 1,
      deficitLabel: null,
      cooldownLabel: null,
    })
    expect(paletteItemState({ energy: 75, cost: 100, cooldown: 0 })).toEqual({
      status: 'poor',
      deficit: 25,
      progress: 0.75,
      deficitLabel: '-25',
      cooldownLabel: null,
    })
    expect(paletteItemState({ energy: 120, cost: 50, cooldown: 15 })).toEqual({
      status: 'cooldown',
      deficit: 0,
      progress: 1,
      deficitLabel: null,
      cooldownLabel: '1.5s',
    })
    expect(paletteItemState({ energy: 20, cost: 50, cooldown: 8 })).toEqual({
      status: 'cooldown',
      deficit: 30,
      progress: 0.4,
      deficitLabel: '-30',
      cooldownLabel: '0.8s',
    })
  })

  it('résume l accessibilité des 3 robots dans le bloc énergie', () => {
    const low = energyBarInfo(25)
    expect(low.low).toBe(true)
    expect(low.affordableCount).toBe(0)
    expect(low.minCost).toBe(50)
    expect(low.progressToNext).toBe(0.5)
    expect(low.affordable).toEqual({ generator: false, laser: false, shield: false })

    const genOnly = energyBarInfo(GAME_CONFIG.robots.generator.cost)
    expect(genOnly.low).toBe(false)
    expect(genOnly.affordableCount).toBe(1)
    expect(genOnly.progressToNext).toBe(1)
    expect(genOnly.affordable).toEqual({ generator: true, laser: false, shield: false })

    const two = energyBarInfo(GAME_CONFIG.robots.shield.cost)
    expect(two.low).toBe(false)
    expect(two.affordableCount).toBe(2)
    expect(two.affordable).toEqual({ generator: true, laser: false, shield: true })

    const full = energyBarInfo(150)
    expect(full.low).toBe(false)
    expect(full.affordableCount).toBe(3)
    expect(full.progressToNext).toBe(1)
    expect(full.affordable).toEqual({ generator: true, laser: true, shield: true })
  })

  it('gère les valeurs négatives ou non finies sans NaN dans energyBarInfo', () => {
    const neg = energyBarInfo(-10)
    expect(neg.low).toBe(true)
    expect(neg.progressToNext).toBe(0)
    const nan = energyBarInfo(Number.NaN)
    expect(nan.low).toBe(true)
    expect(nan.progressToNext).toBe(0)
  })
})

describe('endOverlayInfo / resultWaveRatio', () => {
  it('retourne null pendant la partie et les infos arcade en victoire ou défaite', () => {
    expect(
      endOverlayInfo({ status: 'playing', wave: 2, totalWaves: 5, score: 120, kills: 8 }),
    ).toBeNull()

    expect(
      endOverlayInfo({ status: 'victory', wave: 5, totalWaves: 5, score: 940, kills: 42 }),
    ).toEqual({
      title: 'VICTOIRE !',
      badge: '★ VICTOIRE',
      subtitle: 'Toutes les vagues repoussées',
      meta: 'Vagues 5/5 · 940 PTS · 42 élim.',
      tone: 'accent',
      accessibilityLabel: 'VICTOIRE ! Toutes les vagues repoussées. Vagues 5/5 · 940 PTS · 42 élim.',
    })

    expect(
      endOverlayInfo({ status: 'defeat', wave: 3, totalWaves: 5, score: 310, kills: 19 }),
    ).toEqual({
      title: 'PERCÉ !',
      badge: '✕ DÉFAITE',
      subtitle: 'Un alien a percé la base',
      meta: 'Vagues 3/5 · 310 PTS · 19 élim.',
      tone: 'danger',
      accessibilityLabel: 'PERCÉ ! Un alien a percé la base. Vagues 3/5 · 310 PTS · 19 élim.',
    })
  })

  it('calcule resultWaveRatio borné entre 0 et 1 même sur entrées invalides', () => {
    expect(resultWaveRatio(0, 5)).toBe(0)
    expect(resultWaveRatio(3, 6)).toBe(0.5)
    expect(resultWaveRatio(7, 5)).toBe(1)
    expect(resultWaveRatio(2, 0)).toBe(0)
    expect(resultWaveRatio(Number.NaN, 5)).toBe(0)
  })
})
