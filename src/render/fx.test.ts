import { beforeEach, describe, expect, it } from '@jest/globals'
import * as fs from 'fs'
import * as path from 'path'
import { sizes } from '@/src/theme'
import {
  bossBarFlash,
  cancelCellPress,
  cellDeny,
  cellDenyAlpha,
  cellPress,
  bossBarPctText,
  bossHud,
  bossKill,
  bossKillBarAlpha,
  bossKillFlashAlpha,
  bossKillProgress,
  bossKillWaveProgress,
  bossSpawn,
  bossSpawnBorderAlpha,
  bossSpawnProgress,
  bossSpawnWaveProgress,
  cancelRecycleHold,
  currentStreak,
  flashAlpha,
  generatorCharge,
  generatorSurge,
  laserBeamPulseProgress,
  laserImpactPulse,
  laserOverheatPulse,
  laserTargetElevationOffset,
  shieldCriticalPulse,
  shieldWearStage,
  fastDashPulse,
  fastStretchX,
  flyerHoverPulse,
  tankArmorStage,
  tankStompImpact,
  trackedHeat,
  updateLaserHeat,
  wavePulse,
  wavePulseProgress,
  wavePulseSweepX,
  particleAt,
  particles,
  popScale,
  popupProgress,
  popups,
  recycleHold,
  recycleHoldProgress,
  registerCellDenied,
  registerKill,
  registerRecycled,
  registerVictory,
  resetFx,
  rings,
  setFxQuality,
  shakeOffset,
  spawnParticles,
  spawnPopup,
  startCellPress,
  startRecycleHold,
  streak,
  sweepTracked,
  track,
  trackedCount,
  triggerBossSpawn,
  triggerShake,
  triggerWaveClear,
  triggerWavePulse,
  updateBossBar,
  victoryBorderAlpha,
  victoryFlashAlpha,
  victoryFx,
  victoryProgress,
  victoryWaveProgress,
  waveClear,
  waveClearProgress,
  waveClearSweepX,
} from './fx'

const F = sizes.game.fx

beforeEach(() => resetFx())

describe('particules', () => {
  it('vivent puis s’éteignent, pool fixe', () => {
    const n = particles.length
    spawnParticles(3, 2, 10, 'explosion', 1000)
    expect(particles.filter((p) => p.active)).toHaveLength(10)
    const out = { x: 0, y: 0, h: 0, alpha: 0 }
    expect(particleAt(particles[0], 1100, out)).toBe(true)
    expect(out.alpha).toBeGreaterThan(0)
    expect(out.alpha).toBeLessThanOrEqual(1)
    expect(particleAt(particles[0], 1000 + F.particleLifeMs * 2, out)).toBe(false)
    expect(particles[0].active).toBe(false)
    spawnParticles(0, 0, n * 3, 'accent', 5000) // dépasse le pool : recyclage
    expect(particles).toHaveLength(n)
    expect(particles.every((p) => p.active)).toBe(true)
  })
})

describe('débris 3D', () => {
  it('sautent puis retombent au sol (h >= 0) et y restent', () => {
    spawnParticles(3, 2, 1, 'explosion', 0)
    const p = particles.find((q) => q.active)!
    p.life = 5000
    const o = { x: 0, y: 0, h: 0, alpha: 0 }
    let maxH = 0
    for (let ms = 0; ms < 4000; ms += 20) {
      particleAt(p, ms, o)
      expect(o.h).toBeGreaterThanOrEqual(0)
      maxH = Math.max(maxH, o.h)
    }
    expect(maxH).toBeGreaterThan(0.25)
    particleAt(p, 4000, o)
    expect(o.h).toBe(0)
  })
  it('qualité Basse : moins de débris', () => {
    setFxQuality('low')
    spawnParticles(0, 0, 10, 'accent', 0)
    expect(particles.filter((q) => q.active).length).toBeLessThan(10)
    setFxQuality('high')
  })
})

describe('combo et éliminations', () => {
  it('série continue dans la fenêtre, remise à 1 après le délai', () => {
    registerKill(0, 5, 1, 'fast', false)
    registerKill(1000, 5, 1, 'fast', false)
    registerKill(2000, 5, 1, 'fast', false)
    expect(streak.count).toBe(3)
    expect(currentStreak(2500)).toBe(3)
    expect(currentStreak(2000 + F.comboWindowMs + 1)).toBe(0)
    registerKill(2000 + F.comboWindowMs + 10, 5, 1, 'fast', false)
    expect(streak.count).toBe(1)
    expect(streak.best).toBe(3)
  })
  it('un kill crée popup + anneau + particules ; le boss en crée davantage', () => {
    registerKill(0, 4, 2, 'tank', false)
    const normal = particles.filter((p) => p.active).length
    expect(popups.some((p) => p.active && p.text === '+10')).toBe(true)
    expect(rings.some((r) => r.active)).toBe(true)
    resetFx()
    registerKill(0, 4, 2, 'tank', true)
    expect(particles.filter((p) => p.active).length).toBeGreaterThan(normal)
    expect(popups.some((p) => p.active && p.text === '+100')).toBe(true)
  })
  it('popups : progression 0..1 puis terminé', () => {
    spawnPopup(1, 1, '+10', 'popupText', 100)
    expect(popupProgress(popups[0], 100 + F.popupMs / 2)).toBeCloseTo(0.5, 5)
    expect(popupProgress(popups[0], 100 + F.popupMs + 1)).toBe(-1)
    expect(popups[0].active).toBe(false)
  })
})

describe('recyclage', () => {
  it('anneau doré, étincelles à la couleur du robot et « +N » doré au-dessus de la case', () => {
    registerRecycled(1000, 3, 2, 25, 'generator')
    const ring = rings.find((r) => r.active)!
    expect(ring.color).toBe('gold')
    expect(ring.x).toBe(3.5)
    expect(ring.y).toBe(2.5)
    const sparks = particles.filter((p) => p.active)
    expect(sparks).toHaveLength(F.recycleParticles)
    expect(sparks.every((p) => p.color === 'generator')).toBe(true)
    const pop = popups.filter((p) => p.active)
    expect(pop).toHaveLength(1)
    expect(pop[0].text).toBe('+25')
    expect(pop[0].color).toBe('gold')
    expect(pop[0].size).toBe(F.producedPopupFont)
    expect(streak.count).toBe(0) // pas une élimination : le combo ne bouge pas
  })
  it('la boucle de jeu déclenche l’effet et le tintement sur l’événement recycled', () => {
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    const rec = game.slice(game.indexOf("case 'recycled':"), game.indexOf("case 'killed':"))
    expect(rec).toContain('registerRecycled(now, e.col, e.lane, e.refund, e.robot)')
    expect(rec).toContain("playSfx('energy')")
  })
})

describe('secousse d’écran', () => {
  it('décroît puis s’arrête ; garde la plus forte', () => {
    const o = { x: 0, y: 0 }
    expect(shakeOffset(0, o)).toBe(false)
    triggerShake(1000, { amp: 10, ms: 500 })
    expect(shakeOffset(1100, o)).toBe(true)
    expect(Math.abs(o.x)).toBeLessThanOrEqual(10)
    expect(shakeOffset(1600, o)).toBe(false)
    expect(o).toEqual({ x: 0, y: 0 })
    triggerShake(2000, { amp: 10, ms: 500 })
    triggerShake(2050, { amp: 2, ms: 100 }) // plus faible : ignorée
    expect(shakeOffset(2300, o)).toBe(true)
  })
})

describe('suivi des cibles', () => {
  it('éclair à la perte de PV, limité dans le temps', () => {
    const t = track(1, 100, 0, 1)
    expect(flashAlpha(t, 0)).toBe(0)
    track(1, 90, 100, 2)
    expect(flashAlpha(t, 110)).toBeGreaterThan(0)
    expect(flashAlpha(t, 100 + F.flashMs + 1)).toBe(0)
    track(1, 80, 150, 3) // trop tôt : pas de nouvel éclair
    expect(t.flashUntil).toBeLessThanOrEqual(100 + F.flashMs)
    track(1, 70, 100 + F.flashRetriggerMs + 1, 4)
    expect(flashAlpha(t, 100 + F.flashRetriggerMs + 5)).toBeGreaterThan(0)
  })
  it('apparition avec rebond puis échelle 1', () => {
    const t = track(2, 50, 1000, 1)
    expect(popScale(t, 1000)).toBeLessThan(0.1)
    const mid = popScale(t, 1000 + F.popInMs * 0.7)
    expect(mid).toBeGreaterThan(0.9)
    expect(popScale(t, 1000 + F.popInMs + 1)).toBe(1)
  })
  it('balayage des entités disparues', () => {
    track(1, 10, 0, 5)
    track(2, 10, 0, 5)
    track(1, 10, 16, 6)
    sweepTracked(6)
    expect(trackedCount()).toBe(1)
  })
})

describe('jauge d’appui long de recyclage', () => {
  it('reste à 0 hors maintien et pendant le délai anti-tap, puis monte de 0 à 1', () => {
    expect(recycleHoldProgress(1000)).toBe(0)
    startRecycleHold(2, 4, 25, 1000)
    expect(recycleHold.active).toBe(true)
    expect(recycleHold.refund).toBe(25)
    expect(recycleHoldProgress(1000)).toBe(0)
    expect(recycleHoldProgress(1000 + F.recycleHoldDelayMs)).toBe(0)
    const mid = 1000 + Math.round((F.recycleHoldDelayMs + sizes.game.longPressMs) / 2)
    const p = recycleHoldProgress(mid)
    expect(p).toBeGreaterThan(0.4)
    expect(p).toBeLessThan(0.6)
    expect(recycleHoldProgress(1000 + sizes.game.longPressMs)).toBe(1)
    expect(recycleHoldProgress(1000 + sizes.game.longPressMs + 500)).toBe(1)
  })
  it('s’annule proprement sur cancelRecycleHold et resetFx', () => {
    startRecycleHold(1, 3, 50, 2000)
    cancelRecycleHold()
    expect(recycleHold.active).toBe(false)
    expect(recycleHoldProgress(2300)).toBe(0)
    startRecycleHold(1, 3, 50, 3000)
    resetFx()
    expect(recycleHold.active).toBe(false)
    expect(recycleHoldProgress(3300)).toBe(0)
  })
  it('la grille branche onPressIn et onPressOut sur la jauge de recyclage', () => {
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    expect(game).toContain('startRecycleHold(cell.lane, cell.col, refund, now)')
    expect(game).toContain('onPressOut={onPressOut}')
  })
})

describe('barre de PV arcade du boss', () => {
  it('initialise plein, déclenche éclair et traînée de dégâts lissée', () => {
    updateBossBar(42, 600, 600, 1000)
    expect(bossHud.ratio).toBe(1)
    expect(bossHud.trail).toBe(1)
    expect(bossBarFlash(1000)).toBe(0)

    updateBossBar(42, 300, 600, 1050)
    expect(bossHud.ratio).toBeCloseTo(0.5, 5)
    expect(bossHud.trail).toBeGreaterThan(0.5)
    expect(bossHud.trail).toBeLessThan(1)
    expect(bossBarFlash(1050)).toBeCloseTo(1, 5)
    expect(bossBarFlash(1050 + F.bossBarFlashMs + 1)).toBe(0)

    // la traînée rattrape progressivement les PV restants puis se cale dessus
    for (let t = 1150; t <= 3500; t += 100) updateBossBar(42, 300, 600, t)
    expect(bossHud.trail).toBeCloseTo(0.5, 5)
  })
  it('se réinitialise sur un nouveau boss et sur resetFx', () => {
    updateBossBar(1, 200, 600, 1000)
    updateBossBar(2, 600, 600, 1100)
    expect(bossHud.bossId).toBe(2)
    expect(bossHud.ratio).toBe(1)
    expect(bossHud.trail).toBe(1)
    resetFx()
    expect(bossHud.bossId).toBe(-1)
  })
  it('formate le pourcentage sans jamais afficher 0% pour un boss encore en vie', () => {
    expect(bossBarPctText(1)).toBe('100%')
    expect(bossBarPctText(0.501)).toBe('51%')
    expect(bossBarPctText(0.001)).toBe('1%')
    expect(bossBarPctText(0)).toBe('0%')
  })
})

describe('jauge de charge des générateurs', () => {
  it('monte de 0 à 1 entre la pose et nextActionTick et reste bornée', () => {
    expect(generatorCharge(100, 460, 360)).toBe(0)
    expect(generatorCharge(280, 460, 360)).toBeCloseTo(0.5, 5)
    expect(generatorCharge(424, 460, 360)).toBeCloseTo(0.9, 5)
    expect(generatorCharge(460, 460, 360)).toBe(1)
    expect(generatorCharge(500, 460, 360)).toBe(1)
    // bornes défensives (valeurs invalides ou non-générateur)
    expect(generatorCharge(100, 0, 360)).toBe(0)
    expect(generatorCharge(100, 460, 0)).toBe(0)
    expect(generatorCharge(0, 600, 360)).toBe(0)
  })
  it('déclenche la pulsation de surtension uniquement en fin de charge (≥ genSurgeStart)', () => {
    expect(generatorSurge(0, 1000)).toBe(0)
    expect(generatorSurge(F.genSurgeStart - 0.01, 1000)).toBe(0)
    const late = generatorSurge(0.95, 1000)
    expect(late).toBeGreaterThan(0)
    expect(late).toBeLessThanOrEqual(1)
    expect(generatorSurge(1, 0)).toBeGreaterThan(0)
  })
  it('drawGame utilise la jauge de charge sur les générateurs', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    expect(draw).toContain('generatorCharge(s.tick, r.nextActionTick, GEN_INTERVAL_TICKS)')
    expect(draw).toContain('generatorSurge(charge, now)')
  })
})

describe('usure visuelle progressive des boucliers', () => {
  it('classe intact (0), fissuré (1) et critique (2) selon les seuils de PV', () => {
    expect(shieldWearStage(300, 300)).toBe(0)
    expect(shieldWearStage(200, 300)).toBe(0) // 66.7 % > 66 %
    expect(shieldWearStage(198, 300)).toBe(1) // 66 % -> stade 1
    expect(shieldWearStage(120, 300)).toBe(1) // 40 % -> stade 1
    expect(shieldWearStage(99, 300)).toBe(2) // 33 % -> stade 2
    expect(shieldWearStage(10, 300)).toBe(2)
  })

  it('gère les cas limites (maxHp nul ou PV à zéro) sans erreur', () => {
    expect(shieldWearStage(100, 0)).toBe(0)
    expect(shieldWearStage(0, 300)).toBe(2)
    expect(shieldWearStage(-5, 300)).toBe(2)
  })

  it('pulse uniquement au stade critique dans la plage [0.35, 1]', () => {
    expect(shieldCriticalPulse(0, 1000)).toBe(0)
    expect(shieldCriticalPulse(1, 1000)).toBe(0)
    const samples = [0, 65, 130, 195, 260].map((t) => shieldCriticalPulse(2, t))
    for (const v of samples) {
      expect(v).toBeGreaterThanOrEqual(0.349)
      expect(v).toBeLessThanOrEqual(1.001)
    }
    expect(Math.max(...samples)).toBeGreaterThan(0.95)
    expect(Math.min(...samples)).toBeLessThan(0.4)
  })
})

describe('chauffe et verrouillage des lasers', () => {
  it('monte pendant le tir continu, se plafonne à 1 puis refroidit jusqu’à 0 au repos', () => {
    const t = track(501, 100, 1000, 1)
    expect(trackedHeat(501)).toBe(0)
    expect(trackedHeat(9999)).toBe(0)

    let h = 0
    for (let now = 1100; now <= 4000; now += 100) {
      h = updateLaserHeat(t, true, now)
    }
    expect(h).toBe(1)
    expect(trackedHeat(501)).toBe(1)

    for (let now = 4100; now <= 7500; now += 100) {
      h = updateLaserHeat(t, false, now)
    }
    expect(h).toBe(0)
    expect(trackedHeat(501)).toBe(0)
  })

  it('se fige proprement en pause sans saut à la reprise', () => {
    const t = track(502, 100, 1000, 1)
    const beforePause = updateLaserHeat(t, true, 1200)
    expect(beforePause).toBeGreaterThan(0)
    expect(updateLaserHeat(t, true, 6200, true)).toBe(beforePause)
    const afterResume = updateLaserHeat(t, true, 6300, false)
    expect(afterResume - beforePause).toBeCloseTo(F.laserHeatUpPerSec * 0.1, 4)
  })

  it('déclenche la pulsation de surchauffe uniquement au-delà de laserOverheatStart et se réinitialise', () => {
    expect(laserOverheatPulse(0, 1000)).toBe(0)
    expect(laserOverheatPulse(F.laserOverheatStart - 0.01, 1000)).toBe(0)
    const hot = laserOverheatPulse(0.95, 1000)
    expect(hot).toBeGreaterThan(0)
    expect(hot).toBeLessThanOrEqual(1)

    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    expect(draw).toContain('updateLaserHeat(tr, firing, now')
    expect(draw).toContain('drawLaserLocks(canvas, s, lane, v, now)')

    resetFx()
    expect(trackedHeat(501)).toBe(0)
  })
})

describe('signature visuelle des aliens Volants et Tanks', () => {
  it('pulse le réacteur du Volant dans la plage [0, 1] avec déphasage par id', () => {
    const samples = [0, 105, 210, 315, 420].map((t) => flyerHoverPulse(t, 1))
    for (const v of samples) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(Math.max(...samples)).toBeGreaterThan(0.9)
    expect(Math.min(...samples)).toBeLessThan(0.1)
    expect(flyerHoverPulse(100, 1)).not.toBeCloseTo(flyerHoverPulse(100, 2), 3)
  })

  it('classe le blindage du Tank en intact (0), fissuré (1) et critique (2)', () => {
    expect(tankArmorStage(400, 400)).toBe(0)
    expect(tankArmorStage(250, 400)).toBe(0) // 62.5 % > 60 %
    expect(tankArmorStage(240, 400)).toBe(1) // 60 % -> stade 1
    expect(tankArmorStage(150, 400)).toBe(1) // 37.5 % -> stade 1
    expect(tankArmorStage(120, 400)).toBe(2) // 30 % -> stade 2
    expect(tankArmorStage(0, 400)).toBe(2)
    expect(tankArmorStage(100, 0)).toBe(0)
  })

  it('déclenche une impulsion de pas lourd uniquement au contact du sol', () => {
    // Pour id = 0, sin(now / 420) = 0 quand now = 0 -> impact maximal (1)
    expect(tankStompImpact(0, 0)).toBeCloseTo(1, 5)
    // À mi-foulée (now = 420 * PI / 2), sin = 1 -> hors zone d'impact (0)
    expect(tankStompImpact(420 * (Math.PI / 2), 0)).toBe(0)
    // Juste après le contact (sin ≈ 0.12 = moitié de la zone 0.24) -> impact ≈ 0.5
    const mid = tankStompImpact(420 * Math.asin(0.12), 0)
    expect(mid).toBeGreaterThan(0.45)
    expect(mid).toBeLessThan(0.55)
  })

  it('est branché dans drawGame.ts pour les Volants et les Tanks', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    expect(draw).toContain('flyerHoverPulse(now, a.id)')
    expect(draw).toContain('tankArmorStage(a.hp, a.maxHp)')
    expect(draw).toContain('tankStompImpact(now, a.id)')
  })
})

describe('prévisualisation de case au toucher & éclair de refus', () => {
  it('active, met à jour et annule proprement la prévisualisation de case', () => {
    resetFx()
    expect(cellPress.active).toBe(false)
    startCellPress(2, 4)
    expect(cellPress).toEqual({ active: true, lane: 2, col: 4 })
    cancelCellPress()
    expect(cellPress.active).toBe(false)
  })

  it("déclenche un éclair de refus qui décroît de 1 à 0 sur cellDenyMs et se réinitialise", () => {
    resetFx()
    expect(cellDenyAlpha(1000)).toBe(0)
    registerCellDenied(1, 3, 1000)
    expect(cellDeny.lane).toBe(1)
    expect(cellDeny.col).toBe(3)
    expect(cellDenyAlpha(1000)).toBeCloseTo(1, 5)
    expect(cellDenyAlpha(1000 + F.cellDenyMs / 2)).toBeCloseTo(0.5, 5)
    expect(cellDenyAlpha(1000 + F.cellDenyMs)).toBe(0)
    resetFx()
    expect(cellDenyAlpha(1000)).toBe(0)
  })

  it('est branché dans drawGame.ts et app/game.tsx sans toucher au score', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    expect(draw).toContain('drawCellPress(canvas, s, v, now, selected, k)')
    expect(draw).toContain('drawCellDeny(canvas, now, k)')
    expect(game).toContain('startCellPress(cell.lane, cell.col)')
    expect(game).toContain('registerCellDenied(cell.lane, cell.col, now)')
  })
})

describe('signature visuelle des aliens Rapides (traînée de vitesse & dash)', () => {
  it('déclenche une impulsion de dash bornée dans [0, 1] avec pic au milieu de la fenêtre et repos hors fenêtre', () => {
    const period = F.fastDashPeriodMs
    const midDash = period * (F.fastDashDuty / 2)
    const outsideDash = period * (F.fastDashDuty + 0.15)
    expect(fastDashPulse(0, 0)).toBeCloseTo(0, 5)
    expect(fastDashPulse(midDash, 0)).toBeCloseTo(1, 5)
    expect(fastDashPulse(outsideDash, 0)).toBe(0)
    // déphasage par id : deux aliens Rapides ne dashent pas en même temps
    expect(fastDashPulse(midDash, 0)).not.toBeCloseTo(fastDashPulse(midDash, 1), 3)
  })

  it("borne l'étirement horizontal de la soucoupe entre 1 et 1 + fastStretchAmount", () => {
    expect(fastStretchX(0)).toBe(1)
    expect(fastStretchX(-0.5)).toBe(1)
    expect(fastStretchX(0.5)).toBeCloseTo(1 + F.fastStretchAmount * 0.5, 5)
    expect(fastStretchX(1)).toBeCloseTo(1 + F.fastStretchAmount, 5)
    expect(fastStretchX(2)).toBeCloseTo(1 + F.fastStretchAmount, 5)
  })

  it('est branché dans drawGame.ts et skiaKit.ts sans toucher au score', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    const kit = fs.readFileSync(path.join(__dirname, 'skiaKit.ts'), 'utf8')
    expect(draw).toContain('fastDashPulse(now, a.id)')
    expect(draw).toContain('fastStretchX(dash)')
    expect(draw).toContain('sh.fastChevron')
    expect(kit).toContain('fastChevron:')
  })
})

describe('retour visuel des faisceaux laser et impacts', () => {
  it('fait progresser les impulsions dans [0, 1), les espace et accélère avec la chauffe', () => {
    const p0 = laserBeamPulseProgress(100, 1, 0, 2, 0)
    const p1 = laserBeamPulseProgress(100, 1, 1, 2, 0)
    expect(p0).toBeGreaterThanOrEqual(0)
    expect(p0).toBeLessThan(1)
    expect(p1).toBeGreaterThanOrEqual(0)
    expect(p1).toBeLessThan(1)
    // deux impulsions sont déphasées d'un demi-cycle
    const diff = Math.abs(p1 - p0)
    expect(Math.min(diff, 1 - diff)).toBeCloseTo(0.5, 5)
    // deux robots distincts sont déphasés
    expect(laserBeamPulseProgress(100, 1, 0, 2, 0)).not.toBeCloseTo(laserBeamPulseProgress(100, 2, 0, 2, 0), 3)
    // la chauffe accélère le défilement sur un même pas de temps
    const dt = 40
    const coldStep = (laserBeamPulseProgress(dt, 0, 0, 1, 0) - laserBeamPulseProgress(0, 0, 0, 1, 0) + 1) % 1
    const hotStep = (laserBeamPulseProgress(dt, 0, 0, 1, 1) - laserBeamPulseProgress(0, 0, 0, 1, 1) + 1) % 1
    expect(hotStep).toBeGreaterThan(coldStep)
  })

  it("vise plus haut pour les Volants et le Boss que pour les aliens au sol", () => {
    const ground = laserTargetElevationOffset('fast')
    expect(laserTargetElevationOffset('tank')).toBe(ground)
    expect(laserTargetElevationOffset('flyer')).toBeGreaterThan(ground)
    expect(laserTargetElevationOffset('boss')).toBeGreaterThan(ground)
  })

  it("borne l'étincelle d'impact dans [0, 1] et l'amplifie avec la chauffe", () => {
    const cold = laserImpactPulse(500, 3, 0)
    const hot = laserImpactPulse(500, 3, 1)
    expect(cold).toBeGreaterThanOrEqual(0)
    expect(cold).toBeLessThanOrEqual(1)
    expect(hot).toBeGreaterThanOrEqual(cold)
    expect(hot).toBeLessThanOrEqual(1)
  })

  it('est branché dans drawGame.ts et skiaKit.ts sans toucher au score', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    const skia = fs.readFileSync(path.join(__dirname, 'skiaKit.ts'), 'utf8')
    expect(draw).toContain('laserBeamPulseProgress(now, r.id, i, pulseCount, heat)')
    expect(draw).toContain('laserTargetElevationOffset(t.type)')
    expect(draw).toContain('laserImpactPulse(now, t.id, heat)')
    expect(draw).toContain('sh.laserImpactStar')
    expect(skia).toContain('laserImpactStar:')
  })
})

describe('séquence de destruction du boss (ondes échelonnées, flash et barre 0 %)', () => {
  it('déclenche la séquence sur registerKill(boss=true), progresse dans [0, 1) puis s’éteint', () => {
    expect(bossKillProgress(1000)).toBe(-1)
    registerKill(1000, 6.2, 2, 'boss', true)
    expect(bossKill.active).toBe(true)
    expect(bossKill.x).toBeCloseTo(6.2, 5)
    expect(bossKill.y).toBeCloseTo(2.5, 5)
    expect(bossKillProgress(1000)).toBeCloseTo(0, 5)
    expect(bossKillProgress(1000 + F.bossKillMs / 2)).toBeCloseTo(0.5, 5)
    expect(bossKillProgress(1000 + F.bossKillMs)).toBe(-1)
    expect(bossKill.active).toBe(false)
  })

  it('échelonne les 3 ondes de choc avec bossKillWaveStepMs et les borne à [0, 1)', () => {
    registerKill(2000, 5, 1, 'boss', true)
    expect(bossKillWaveProgress(2000, 0)).toBeCloseTo(0, 5)
    expect(bossKillWaveProgress(2000, 1)).toBe(-1)
    expect(bossKillWaveProgress(2000, 2)).toBe(-1)
    const t1 = 2000 + F.bossKillWaveStepMs + 10
    expect(bossKillWaveProgress(t1, 0)).toBeGreaterThan(bossKillWaveProgress(t1, 1))
    expect(bossKillWaveProgress(t1, 1)).toBeGreaterThan(0)
    expect(bossKillWaveProgress(t1, 2)).toBe(-1)
    const t2 = 2000 + 2 * F.bossKillWaveStepMs + 10
    expect(bossKillWaveProgress(t2, 2)).toBeGreaterThan(0)
    expect(bossKillWaveProgress(t2, 1)).toBeGreaterThan(bossKillWaveProgress(t2, 2))
    expect(bossKillWaveProgress(t2, -1)).toBe(-1)
    expect(bossKillWaveProgress(t2, F.bossKillWaveCount)).toBe(-1)
  })

  it('décroît le flash d’écran et la barre 0 %, émet des particules multi-couleurs et se réinitialise', () => {
    registerKill(3000, 4, 3, 'boss', true)
    expect(bossKillFlashAlpha(3000)).toBeCloseTo(F.bossKillFlashAlpha, 5)
    expect(bossKillFlashAlpha(3000 + F.bossKillFlashMs / 2)).toBeCloseTo(F.bossKillFlashAlpha * 0.25, 5)
    expect(bossKillFlashAlpha(3000 + F.bossKillFlashMs)).toBe(0)

    expect(bossKillBarAlpha(3000)).toBeCloseTo(1, 5)
    expect(bossKillBarAlpha(3000 + F.bossKillBarMs / 2)).toBeCloseTo(0.5, 5)
    expect(bossKillBarAlpha(3000 + F.bossKillBarMs)).toBe(0)

    const activeColors = new Set(particles.filter((p) => p.active).map((p) => p.color))
    expect(activeColors.has('boss')).toBe(true)
    expect(activeColors.has('gold')).toBe(true)
    expect(activeColors.has('hitFlash')).toBe(true)

    resetFx()
    expect(bossKill.active).toBe(false)
    expect(bossKillFlashAlpha(3000)).toBe(0)
    expect(bossKillBarAlpha(3000)).toBe(0)
  })

  it('est branché dans drawGame.ts sans toucher au score ni au moteur', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    expect(draw).toContain('drawBossKillFx(canvas, v, now, hi)')
    expect(draw).toContain('bossKillWaveProgress(now, i)')
    expect(draw).toContain('bossKillFlashAlpha(now)')
    expect(draw).toContain('bossKillBarAlpha(now)')
  })
})

describe('transition de vague & arrivée du Boss (visuel seul)', () => {
  beforeEach(() => resetFx())

  it('balaie la grille de droite à gauche sur wavePulseMs puis se désactive', () => {
    expect(wavePulseProgress(1000)).toBe(-1)
    triggerWavePulse(1000)
    expect(wavePulse.active).toBe(true)
    expect(wavePulseProgress(1000)).toBeCloseTo(0, 5)
    expect(wavePulseSweepX(0, 9.5)).toBeCloseTo(9.5, 5)
    const mid = wavePulseProgress(1000 + F.wavePulseMs / 2)
    expect(mid).toBeCloseTo(0.5, 5)
    expect(wavePulseSweepX(mid, 9.5)).toBeCloseTo(9.5 * 0.25, 5)
    expect(wavePulseSweepX(1, 9.5)).toBeCloseTo(0, 5)
    expect(wavePulseProgress(1000 + F.wavePulseMs)).toBe(-1)
    expect(wavePulse.active).toBe(false)
  })

  it("déclenche l'arrivée du Boss avec portails échelonnés, bordure d'alerte, particules et remise à zéro", () => {
    expect(bossSpawnProgress(2000)).toBe(-1)
    expect(bossSpawnBorderAlpha(2000)).toBe(0)
    triggerBossSpawn(2, 9.3, 2000)
    expect(bossSpawn).toEqual({ active: true, lane: 2, x: 9.3, start: 2000 })
    expect(bossSpawnProgress(2000)).toBeCloseTo(0, 5)
    expect(bossSpawnWaveProgress(2000, 0)).toBeCloseTo(0, 5)
    expect(bossSpawnWaveProgress(2000, 1)).toBe(-1)
    const t1 = 2000 + F.bossSpawnWaveStepMs + 10
    expect(bossSpawnWaveProgress(t1, 0)).toBeGreaterThan(bossSpawnWaveProgress(t1, 1))
    expect(bossSpawnWaveProgress(t1, 1)).toBeGreaterThan(0)
    expect(bossSpawnWaveProgress(t1, -1)).toBe(-1)
    expect(bossSpawnWaveProgress(t1, F.bossSpawnWaveCount)).toBe(-1)

    const border = bossSpawnBorderAlpha(2000 + F.bossSpawnMs * 0.25)
    expect(border).toBeGreaterThan(0)
    expect(border).toBeLessThanOrEqual(F.bossSpawnBorderAlpha)
    expect(bossSpawnBorderAlpha(2000 + F.bossSpawnMs)).toBe(0)
    expect(particles.some((p) => p.active && p.color === 'boss')).toBe(true)

    resetFx()
    expect(wavePulse.active).toBe(false)
    expect(bossSpawn.active).toBe(false)
    expect(bossSpawnBorderAlpha(2000)).toBe(0)
  })

  it('est branché dans drawGame.ts et app/game.tsx sans toucher au score ni au moteur', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    expect(draw).toContain('drawWavePulse(canvas, v, now, k)')
    expect(draw).toContain('drawBossSpawnFloor(canvas, v, now, k)')
    expect(draw).toContain('drawBossSpawnFx(canvas, v, now, hi)')
    expect(draw).toContain('drawBossSpawnAlert(canvas, v, now)')
    expect(game).toContain('triggerWavePulse(now)')
    expect(game).toContain('triggerBossSpawn(')
  })
})

describe('fin de vague repoussée & célébration de Victoire (visuel seul)', () => {
  beforeEach(() => resetFx())

  it('balaie la grille de gauche à droite sur waveClearMs puis se désactive', () => {
    expect(waveClearProgress(1000)).toBe(-1)
    triggerWaveClear(1000)
    expect(waveClear.active).toBe(true)
    expect(waveClearProgress(1000)).toBeCloseTo(0, 5)
    expect(waveClearSweepX(0, 9.5)).toBeCloseTo(0, 5)
    const mid = waveClearProgress(1000 + F.waveClearMs / 2)
    expect(mid).toBeCloseTo(0.5, 5)
    expect(waveClearSweepX(mid, 9.5)).toBeCloseTo(9.5 * 0.75, 5)
    expect(waveClearSweepX(1, 9.5)).toBeCloseTo(9.5, 5)
    expect(waveClearProgress(1000 + F.waveClearMs)).toBe(-1)
    expect(waveClear.active).toBe(false)
  })

  it('déclenche la célébration de Victoire (ondes échelonnées, flash doré, cadre pulsé, anneaux) et se réinitialise', () => {
    expect(victoryProgress(2000)).toBe(-1)
    expect(victoryFlashAlpha(2000)).toBe(0)
    expect(victoryBorderAlpha(2000)).toBe(0)

    registerVictory(2000, 9, 5)
    expect(victoryFx).toEqual({ active: true, start: 2000, cx: 4.5, cy: 2.5 })
    expect(victoryProgress(2000)).toBeCloseTo(0, 5)
    expect(victoryFlashAlpha(2000)).toBeCloseTo(F.victoryFlashAlpha, 5)
    expect(victoryFlashAlpha(2000 + F.victoryFlashMs / 2)).toBeCloseTo(F.victoryFlashAlpha * 0.25, 5)
    expect(victoryFlashAlpha(2000 + F.victoryFlashMs)).toBe(0)

    expect(victoryWaveProgress(2000, 0)).toBeCloseTo(0, 5)
    expect(victoryWaveProgress(2000, 1)).toBe(-1)
    const t1 = 2000 + F.victoryWaveStepMs + 10
    expect(victoryWaveProgress(t1, 0)).toBeGreaterThan(victoryWaveProgress(t1, 1))
    expect(victoryWaveProgress(t1, 1)).toBeGreaterThan(0)
    expect(victoryWaveProgress(t1, -1)).toBe(-1)
    expect(victoryWaveProgress(t1, F.victoryWaveCount)).toBe(-1)

    const border = victoryBorderAlpha(2000 + F.victoryFxMs * 0.25)
    expect(border).toBeGreaterThan(0)
    expect(border).toBeLessThanOrEqual(F.victoryBorderAlpha)
    expect(victoryBorderAlpha(2000 + F.victoryFxMs)).toBe(0)
    expect(rings.filter((r) => r.active).length).toBeGreaterThanOrEqual(2)

    resetFx()
    expect(waveClear.active).toBe(false)
    expect(victoryFx.active).toBe(false)
    expect(victoryFlashAlpha(2000)).toBe(0)
    expect(victoryBorderAlpha(2000)).toBe(0)
  })

  it('est branché dans drawGame.ts et app/game.tsx sans toucher au score ni au moteur', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'drawGame.ts'), 'utf8')
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    const hook = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'use-game-loop.ts'), 'utf8')
    expect(draw).toContain('drawWaveClear(canvas, v, now, k)')
    expect(draw).toContain('drawVictoryFx(canvas, v, now, hi)')
    expect(draw).toContain('drawVictoryFrame(canvas, v, now)')
    expect(draw).toContain('victoryFlashAlpha(now)')
    expect(game).toContain('useGameLoop(')
    expect(hook).toContain('triggerWaveClear(now)')
  })
})
