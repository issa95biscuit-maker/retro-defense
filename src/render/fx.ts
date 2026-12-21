import type { AlienType } from '@/src/game/types'
import { colors, sizes } from '@/src/theme'

/**
 * « Game feel » : effets purs (aucune dépendance Skia), testés avec Jest.
 * Pools de taille fixe : rien n'est alloué pendant le rendu (60 fps). Les positions sont en CASES
 * (x = colonne fractionnaire, y = couloir fractionnaire) : indépendantes de la taille de l'écran.
 * Le temps `now` est celui de performance.now() (ms).
 */
const F = sizes.game.fx

export type ColorKey = keyof typeof colors

// ------------------------------------------------------------------ particules (position en forme fermée)

export interface Particle {
  active: boolean
  x: number
  y: number
  vx: number
  vy: number
  /** Vitesse verticale initiale (cases/s) : les débris sautent puis retombent sur le sol et rebondissent. */
  vh: number
  start: number
  life: number
  color: ColorKey
  radius: number
}
const DEBRIS_START_H = 0.25 // cases au-dessus du sol
const DEBRIS_BOUNCE = 0.35
export const particles: Particle[] = Array.from({ length: F.particlePool }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  vh: 0,
  start: 0,
  life: 0,
  color: 'explosion',
  radius: 0,
}))
let particleFactor = 1
/** Qualité Basse : moins de débris. */
export function setFxQuality(q: 'high' | 'low'): void {
  particleFactor = q === 'low' ? sizes.game.view.lowParticleFactor : 1
}
let particleCursor = 0

export function spawnParticles(
  x: number,
  y: number,
  count: number,
  color: ColorKey,
  now: number,
  speed: number = F.particleSpeed,
): void {
  const n = Math.max(Math.round(count * particleFactor), count > 0 ? 1 : 0)
  for (let i = 0; i < n; i++) {
    const p = particles[particleCursor]
    particleCursor = (particleCursor + 1) % particles.length // recycle le plus ancien
    const a = Math.random() * Math.PI * 2
    const v = speed * (0.45 + Math.random() * 0.7)
    p.active = true
    p.x = x
    p.y = y
    p.vx = Math.cos(a) * v * 0.7
    p.vy = Math.sin(a) * v * 0.4 // profondeur : moins de déplacement vers le fond / l'avant
    p.vh = speed * (0.7 + Math.random() * 0.9)
    p.start = now
    p.life = F.particleLifeMs * (0.7 + Math.random() * 0.6)
    p.color = color
    p.radius = F.particleRadius * (0.6 + Math.random() * 0.8)
  }
}

/** Position d'une particule à l'instant now, ou false si elle est éteinte (la désactive). */
export function particleAt(p: Particle, now: number, out: { x: number; y: number; h: number; alpha: number }): boolean {
  if (!p.active) return false
  const ms = now - p.start
  if (ms < 0 || ms >= p.life) {
    p.active = false
    return false
  }
  const t = ms / 1000
  // pseudo-gravité avec un rebond (forme fermée : aucun état par image)
  const g = F.particleGravity * 1.4
  const h0 = DEBRIS_START_H
  const t1 = (p.vh + Math.sqrt(p.vh * p.vh + 2 * g * h0)) / g
  let h: number
  let slide: number
  if (t < t1) {
    h = h0 + p.vh * t - 0.5 * g * t * t
    slide = t
  } else {
    const v2 = -(p.vh - g * t1) * DEBRIS_BOUNCE
    const u = t - t1
    h = Math.max(v2 * u - 0.5 * g * u * u, 0)
    slide = t1 + u * 0.3 // frottement au sol
  }
  out.x = p.x + p.vx * slide
  out.y = p.y + p.vy * slide
  out.h = h
  out.alpha = 1 - ms / p.life
  return true
}

// ------------------------------------------------------------------ anneaux d'explosion

export interface Ring {
  active: boolean
  x: number
  y: number
  start: number
  color: ColorKey
  big: boolean
}
export const rings: Ring[] = Array.from({ length: F.ringPool }, () => ({
  active: false,
  x: 0,
  y: 0,
  start: 0,
  color: 'explosion' as ColorKey,
  big: false,
}))
export function spawnRing(x: number, y: number, now: number, color: ColorKey = 'explosion', big = false): void {
  let slot = rings[0]
  for (const r of rings) {
    if (!r.active) {
      slot = r
      break
    }
    if (r.start < slot.start) slot = r
  }
  slot.active = true
  slot.x = x
  slot.y = y
  slot.start = now
  slot.color = color
  slot.big = big
}

// ------------------------------------------------------------------ popups de texte (+10, COMBO)

export interface Popup {
  active: boolean
  x: number
  y: number
  start: number
  text: string
  color: ColorKey
  size: number
}
export const popups: Popup[] = Array.from({ length: F.popupPool }, () => ({
  active: false,
  x: 0,
  y: 0,
  start: 0,
  text: '',
  color: 'popupText' as ColorKey,
  size: F.popupFont,
}))
export function spawnPopup(
  x: number,
  y: number,
  text: string,
  color: ColorKey,
  now: number,
  size: number = F.popupFont,
): void {
  let slot = popups[0]
  for (const p of popups) {
    if (!p.active) {
      slot = p
      break
    }
    if (p.start < slot.start) slot = p
  }
  slot.active = true
  slot.x = x
  slot.y = y
  slot.start = now
  slot.text = text
  slot.color = color
  slot.size = size
}
/** Avancement 0..1 d'un popup, ou -1 s'il est terminé (le désactive). */
export function popupProgress(p: Popup, now: number): number {
  if (!p.active) return -1
  const t = (now - p.start) / F.popupMs
  if (t < 0 || t >= 1) {
    p.active = false
    return -1
  }
  return t
}

// ------------------------------------------------------------------ série d'éliminations (combo)

const COMBO_TEXT: string[] = Array.from({ length: 41 }, (_, i) => 'COMBO x' + i)
const KILL_TEXT = '+' + 10 // 10 points par alien (même valeur que GAME_CONFIG.score.killPoints)
export const streak = { count: 0, lastKillAt: -1e9, bannerAt: -1e9, best: 0 }

/** Série en cours (0 si le délai est dépassé). */
export function currentStreak(now: number): number {
  return now - streak.lastKillAt <= F.comboWindowMs ? streak.count : 0
}
export function comboText(n: number): string {
  return COMBO_TEXT[Math.min(Math.max(n, 0), COMBO_TEXT.length - 1)]
}

/** Alien éliminé : éclat de particules, anneau, « +10 », série et bannière de combo. */
export function registerKill(now: number, x: number, lane: number, color: ColorKey, boss: boolean): void {
  const y = lane + 0.5
  spawnRing(x, y, now, boss ? 'boss' : 'explosion', boss)
  if (boss) {
    bossKill.active = true
    bossKill.x = x
    bossKill.y = y
    bossKill.start = now
    const mainCount = Math.round(F.bossParticles * 0.5)
    const goldCount = Math.round(F.bossParticles * 0.3)
    const coreCount = Math.max(1, F.bossParticles - mainCount - goldCount)
    spawnParticles(x, y, mainCount, 'boss', now, F.particleSpeed * 1.45)
    spawnParticles(x, y, goldCount, 'gold', now, F.particleSpeed * 1.85)
    spawnParticles(x, y, coreCount, 'hitFlash', now, F.particleSpeed * 2.1)
  } else {
    spawnParticles(x, y, F.killParticles, color, now)
  }
  spawnPopup(
    x,
    y - 0.25,
    boss ? '+100' : KILL_TEXT,
    boss ? 'boss' : 'popupText',
    now,
    boss ? F.popupFont + 5 : F.popupFont,
  )
  streak.count = currentStreak(now) + 1
  streak.lastKillAt = now
  if (streak.count > streak.best) streak.best = streak.count
  if (streak.count >= F.comboMinShow) streak.bannerAt = now
}

export function registerPlaced(now: number, col: number, lane: number, color: ColorKey): void {
  spawnRing(col + 0.5, lane + 0.5, now, color, false)
  spawnParticles(col + 0.5, lane + 0.5, F.placeParticles, color, now, F.particleSpeed * 0.7)
}

/**
 * Recyclage d'un robot : anneau doré, quelques étincelles à la couleur du robot et « +N » doré
 * au-dessus de la case (le remboursement, déjà crédité par le moteur). Affichage seulement.
 */
export function registerRecycled(now: number, col: number, lane: number, refund: number, color: ColorKey): void {
  spawnRing(col + 0.5, lane + 0.5, now, 'gold', false)
  spawnParticles(col + 0.5, lane + 0.5, F.recycleParticles, color, now, F.particleSpeed * 0.5)
  spawnPopup(col + 0.5, lane + 0.2, '+' + refund, 'gold', now, F.producedPopupFont)
}

export function registerVictory(now: number, cols: number, lanes: number): void {
  victoryFx.active = true
  victoryFx.start = now
  victoryFx.cx = cols / 2
  victoryFx.cy = lanes / 2
  spawnRing(cols * 0.35, lanes * 0.5, now, 'accent', true)
  spawnRing(cols * 0.65, lanes * 0.5, now, 'gold', true)
  const keys: ColorKey[] = ['accent', 'magenta', 'gold', 'shield']
  for (let i = 0; i < 6; i++) {
    spawnParticles(
      Math.random() * cols,
      Math.random() * lanes,
      Math.ceil(F.victoryParticles / 6),
      keys[i % keys.length],
      now,
      F.particleSpeed * 1.3,
    )
  }
}

// ------------------------------------------------------------------ secousse d'écran

const shakeState = { start: -1e9, ms: 0, amp: 0 }
export function triggerShake(now: number, s: { amp: number; ms: number }): void {
  const remaining = shakeState.ms - (now - shakeState.start)
  const cur = remaining > 0 ? shakeState.amp * (remaining / shakeState.ms) : 0
  if (s.amp >= cur) {
    shakeState.start = now
    shakeState.ms = s.ms
    shakeState.amp = s.amp
  }
}
/** Décalage (px) de la secousse à l'instant now, amorti en (1-t)². Écrit dans out (aucune allocation). */
export function shakeOffset(now: number, out: { x: number; y: number }): boolean {
  const t = (now - shakeState.start) / (shakeState.ms || 1)
  if (t < 0 || t >= 1) {
    out.x = 0
    out.y = 0
    return false
  }
  const a = shakeState.amp * (1 - t) * (1 - t)
  out.x = Math.sin(now * 0.12) * a
  out.y = Math.cos(now * 0.151) * a * 0.7
  return true
}

// ------------------------------------------------------------------ suivi des cibles (éclair de dégâts, apparition)

export interface Tracked {
  hp: number
  flashUntil: number
  nextFlashAt: number
  born: number
  seen: number
  heat: number
  heatAt: number
}
const tracked = new Map<number, Tracked>()
const HP_EPS = 0.01

/** À appeler une fois par frame et par entité : détecte une perte de PV (éclair limité) et mémorise l'apparition. */
export function track(id: number, hp: number, now: number, frame: number): Tracked {
  let t = tracked.get(id)
  if (!t) {
    t = { hp, flashUntil: -1e9, nextFlashAt: -1e9, born: now, seen: frame, heat: 0, heatAt: now }
    tracked.set(id, t)
    return t
  }
  t.seen = frame
  if (hp < t.hp - HP_EPS && now >= t.nextFlashAt) {
    t.flashUntil = now + F.flashMs
    t.nextFlashAt = now + F.flashRetriggerMs
  }
  t.hp = hp
  return t
}
/** Supprime les entités disparues (appelé de temps en temps). */
export function sweepTracked(frame: number): void {
  for (const [id, t] of tracked) if (t.seen !== frame) tracked.delete(id)
}
export function trackedCount(): number {
  return tracked.size
}
export function flashAlpha(t: Tracked, now: number): number {
  const a = (t.flashUntil - now) / F.flashMs
  return a > 0 ? Math.min(a, 1) : 0
}
/** Rebond d'apparition : 0.. -> 1 avec dépassement (easeOutBack), 1 une fois terminé. */
export function popScale(t: Tracked, now: number): number {
  const k = (now - t.born) / F.popInMs
  if (k >= 1) return 1
  if (k <= 0) return 0.01
  const c1 = F.popOvershoot
  const c3 = c1 + 1
  const u = k - 1
  return 1 + c3 * u * u * u + c1 * u * u
}

// ------------------------------------------------------------------ appui long de recyclage (retour en direct)

export interface RecycleHold {
  active: boolean
  lane: number
  col: number
  startedAt: number
  refund: number
}
export const recycleHold: RecycleHold = { active: false, lane: 0, col: 0, startedAt: -1e9, refund: 0 }

export function startRecycleHold(lane: number, col: number, refund: number, now: number): void {
  recycleHold.active = true
  recycleHold.lane = lane
  recycleHold.col = col
  recycleHold.startedAt = now
  recycleHold.refund = refund
}

export function cancelRecycleHold(): void {
  recycleHold.active = false
}

/** Progression 0..1 de la jauge d'appui long (0 pendant le délai anti-tap ou si inactif). */
export function recycleHoldProgress(now: number, totalMs: number = sizes.game.longPressMs): number {
  if (!recycleHold.active) return 0
  const elapsed = now - recycleHold.startedAt - F.recycleHoldDelayMs
  if (elapsed <= 0) return 0
  const span = Math.max(totalMs - F.recycleHoldDelayMs, 1)
  return Math.min(elapsed / span, 1)
}

// ------------------------------------------------------------------ barre de PV arcade du boss (visuel seul)

const PCT_TEXT: string[] = Array.from({ length: 101 }, (_, i) => i + '%')
export const bossHud = { bossId: -1, ratio: 1, trail: 1, lastNow: -1e9, hitUntil: -1e9 }

/**
 * Met à jour l'état visuel de la barre de PV du boss (traînée de dégâts + éclair à l'impact).
 * Aucune allocation par image ; ne lit que l'état courant du boss.
 */
export function updateBossBar(bossId: number, hp: number, maxHp: number, now: number): void {
  const ratio = maxHp > 0 ? Math.min(Math.max(hp / maxHp, 0), 1) : 0
  if (bossId !== bossHud.bossId) {
    bossHud.bossId = bossId
    bossHud.ratio = ratio
    bossHud.trail = ratio
    bossHud.lastNow = now
    bossHud.hitUntil = -1e9
    return
  }
  if (ratio < bossHud.ratio - 0.0005) bossHud.hitUntil = now + F.bossBarFlashMs
  const dt = Math.min(Math.max(now - bossHud.lastNow, 0), sizes.game.maxFrameMs) / 1000
  if (bossHud.trail > ratio) {
    bossHud.trail = Math.max(ratio, bossHud.trail - F.bossBarTrailPerSec * dt)
  } else {
    bossHud.trail = ratio
  }
  bossHud.ratio = ratio
  bossHud.lastNow = now
}

export function bossBarFlash(now: number): number {
  const a = (bossHud.hitUntil - now) / F.bossBarFlashMs
  return a > 0 ? Math.min(a, 1) : 0
}

/** Libellé pourcentage précalculé (« 1% »..« 100% », « 0% » si nul) sans allocation. */
export function bossBarPctText(ratio: number): string {
  if (!(ratio > 0)) return PCT_TEXT[0]
  const pct = Math.min(100, Math.max(1, Math.ceil(ratio * 100)))
  return PCT_TEXT[pct]
}

// ------------------------------------------------------------------ jauge de charge des générateurs (visuel seul)

/**
 * Progression de charge 0..1 d'un générateur vers sa prochaine production d'énergie (lecture seule).
 * 0 juste après la pose ou une production, 1 juste avant le +25 ⚡.
 */
export function generatorCharge(tick: number, nextActionTick: number, intervalTicks: number): number {
  if (!(intervalTicks > 0) || !(nextActionTick > 0)) return 0
  const remaining = nextActionTick - tick
  if (remaining <= 0) return 1
  const ratio = 1 - remaining / intervalTicks
  return ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio
}

/** Pulsation 0..1 dans la phase finale de charge (≥ genSurgeStart) juste avant la production d'énergie. */
export function generatorSurge(charge: number, now: number): number {
  if (charge < F.genSurgeStart) return 0
  const ramp = (charge - F.genSurgeStart) / Math.max(1 - F.genSurgeStart, 0.01)
  const pulse = 0.5 + 0.5 * Math.sin((now / F.genSurgePulseMs) * Math.PI * 2)
  return Math.min(ramp, 1) * (0.4 + 0.6 * pulse)
}

// ------------------------------------------------------------------ usure visuelle des boucliers (visuel seul)

export type ShieldWearStage = 0 | 1 | 2

/**
 * Stade d'usure visuelle d'un bouclier (0 = intact, 1 = fissuré, 2 = critique).
 * Lecture seule ; aucun effet sur le moteur ou le score.
 */
export function shieldWearStage(hp: number, maxHp: number): ShieldWearStage {
  if (!(maxHp > 0)) return 0
  const ratio = hp / maxHp
  if (ratio <= F.shieldWearStage2) return 2
  if (ratio <= F.shieldWearStage1) return 1
  return 0
}

/** Pulsation d'alerte 0..1 quand un bouclier est en état critique (stade 2), 0 sinon. */
export function shieldCriticalPulse(stage: ShieldWearStage, now: number): number {
  if (stage < 2) return 0
  return 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((now / F.shieldCriticalPulseMs) * Math.PI * 2))
}

// ------------------------------------------------------------------ chauffe et verrouillage des lasers (visuel seul)

/**
 * Met à jour la chauffe visuelle 0..1 d'un canon laser (lecture seule, aucune incidence sur les dégâts ou le score).
 * Monte pendant le tir continu, refroidit au repos, se fige proprement en pause sans saut à la reprise.
 */
export function updateLaserHeat(t: Tracked, firing: boolean, now: number, paused = false): number {
  const dt = Math.min(Math.max(now - t.heatAt, 0), sizes.game.maxFrameMs) / 1000
  t.heatAt = now
  if (paused) return t.heat
  if (firing) {
    t.heat = Math.min(1, t.heat + F.laserHeatUpPerSec * dt)
  } else {
    t.heat = Math.max(0, t.heat - F.laserCoolPerSec * dt)
  }
  return t.heat
}

/** Pulsation 0..1 quand un canon laser est en pleine cadence (≥ laserOverheatStart), 0 sinon. */
export function laserOverheatPulse(heat: number, now: number): number {
  if (heat < F.laserOverheatStart) return 0
  const ramp = (heat - F.laserOverheatStart) / Math.max(1 - F.laserOverheatStart, 0.01)
  const pulse = 0.5 + 0.5 * Math.sin((now / F.laserOverheatPulseMs) * Math.PI * 2)
  return Math.min(ramp, 1) * (0.45 + 0.55 * pulse)
}

/** Retourne la chauffe visuelle actuelle d'un robot suivi (0 si inconnu). */
export function trackedHeat(id: number): number {
  return tracked.get(id)?.heat ?? 0
}

// ------------------------------------------------------------------ signature visuelle Volants et Tanks (visuel seul)

export type TankArmorStage = 0 | 1 | 2

/** Pulsation douce 0..1 du réacteur et de l'anneau d'ancrage au sol d'un alien Volant. */
export function flyerHoverPulse(now: number, id: number): number {
  return 0.5 + 0.5 * Math.sin((now / F.flyerPulseMs) * Math.PI * 2 + id)
}

/**
 * Stade visuel du blindage d'un alien Tank (0 = intact, 1 = fissuré, 2 = percé/critique).
 * Lecture seule ; aucun effet sur le moteur ou le score.
 */
export function tankArmorStage(hp: number, maxHp: number): TankArmorStage {
  if (!(maxHp > 0)) return 0
  const ratio = hp / maxHp
  if (ratio <= F.tankArmorStage2) return 2
  if (ratio <= F.tankArmorStage1) return 1
  return 0
}

/**
 * Impulsion 0..1 au moment exact où le pas lourd d'un Tank touche le sol (synchronisée avec le stomp).
 * Vaut 1 au contact, décroît jusqu'à 0 en dehors de la zone d'impact.
 */
export function tankStompImpact(now: number, id: number): number {
  const phase = Math.abs(Math.sin(now / F.tankStompPeriodMs + id))
  if (phase >= F.tankStompImpactZone) return 0
  return 1 - phase / F.tankStompImpactZone
}

// ------------------------------------------------------------------ signature visuelle aliens Rapides (visuel seul)

/**
 * Impulsion périodique de dash 0..1 d'un alien Rapide (déphasée par id).
 * Vaut 0 en croisière et décrit une arche douce 0 -> 1 -> 0 pendant la fenêtre de dash.
 */
export function fastDashPulse(now: number, id: number): number {
  const raw = now / F.fastDashPeriodMs + id * 0.37
  const phase = ((raw % 1) + 1) % 1
  if (phase >= F.fastDashDuty) return 0
  return Math.sin((phase / F.fastDashDuty) * Math.PI)
}

/** Facteur d'étirement horizontal de la soucoupe Rapide selon l'intensité de dash (1 à 1 + fastStretchAmount). */
export function fastStretchX(dash: number): number {
  const clamped = dash <= 0 ? 0 : dash >= 1 ? 1 : dash
  return 1 + F.fastStretchAmount * clamped
}

// ------------------------------------------------------------------ prévisualisation de case & éclair de refus (visuel seul)

export const cellPress = { active: false, lane: 0, col: 0 }
export const cellDeny = { lane: 0, col: 0, until: -1e9 }

/** Active la prévisualisation tactile sur une case vide de la grille (visuel seul). */
export function startCellPress(lane: number, col: number): void {
  cellPress.active = true
  cellPress.lane = lane
  cellPress.col = col
}

export function cancelCellPress(): void {
  cellPress.active = false
}

/** Déclenche un bref éclair de refus directement sur la case touchée (visuel seul). */
export function registerCellDenied(lane: number, col: number, now: number): void {
  cellDeny.lane = lane
  cellDeny.col = col
  cellDeny.until = now + F.cellDenyMs
}

/** Intensité 0..1 de l'éclair de refus sur la dernière case refusée (0 si expiré). */
export function cellDenyAlpha(now: number): number {
  const a = (cellDeny.until - now) / F.cellDenyMs
  return a > 0 ? Math.min(a, 1) : 0
}


// ------------------------------------------------------------------ faisceaux laser & impacts (visuel seul)

/**
 * Avancement dans [0, 1) d'une impulsion lumineuse parcourant le faisceau laser du canon vers la cible.
 * Déphasé par robotId et accéléré légèrement avec la chauffe (jusqu'à +45 %) pour renforcer la sensation de cadence.
 */
export function laserBeamPulseProgress(
  now: number,
  robotId: number,
  pulseIndex: number,
  count: number,
  heat: number,
): number {
  const safeCount = count > 1 ? count : 1
  const clampedHeat = heat <= 0 ? 0 : heat >= 1 ? 1 : heat
  const period = F.beamPulsePeriodMs / (1 + 0.45 * clampedHeat)
  const raw = (now / period + robotId * 0.37 + pulseIndex / safeCount) % 1
  return raw < 0 ? raw + 1 : raw
}

/**
 * Hauteur de visée (en cases au-dessus du sol projeté) du point d'impact laser selon le type d'alien.
 * Aligne le faisceau sur la hauteur réelle des Volants et du Boss au lieu de viser le sol.
 */
export function laserTargetElevationOffset(type: AlienType): number {
  if (type === 'boss') return 0.45
  if (type === 'flyer') return sizes.game.view.standLift + sizes.game.flyerLift
  return sizes.game.view.standLift + 0.02
}

/**
 * Intensité 0..1 de l'étincelle d'impact au point de contact du faisceau laser.
 * Oscillation rapide déphasée par alien et amplifiée par la chauffe du canon.
 */
export function laserImpactPulse(now: number, targetId: number, heat: number): number {
  const clampedHeat = heat <= 0 ? 0 : heat >= 1 ? 1 : heat
  const wave = 0.5 + 0.5 * Math.sin(now / 36 + targetId * 1.9)
  return Math.min(1, 0.35 + 0.45 * wave + 0.25 * clampedHeat)
}

// ------------------------------------------------------------------ destruction du Boss (visuel seul)

export const bossKill = { active: false, x: 0, y: 0, start: -1e9 }

/** Avancement 0..1 de la séquence de destruction du Boss, ou -1 si terminée/inactive. */
export function bossKillProgress(now: number): number {
  if (!bossKill.active) return -1
  const t = (now - bossKill.start) / F.bossKillMs
  if (t < 0 || t >= 1) {
    if (t >= 1) bossKill.active = false
    return -1
  }
  return t
}

/** Avancement 0..1 de la i-ème onde de choc échelonnée du Boss, ou -1 avant son départ / après sa fin. */
export function bossKillWaveProgress(now: number, waveIndex: number): number {
  if (!bossKill.active || waveIndex < 0 || waveIndex >= F.bossKillWaveCount) return -1
  const elapsed = now - (bossKill.start + waveIndex * F.bossKillWaveStepMs)
  if (elapsed < 0 || elapsed >= F.bossKillWaveDurationMs) return -1
  return elapsed / F.bossKillWaveDurationMs
}

/** Intensité 0..bossKillFlashAlpha du flash d'écran arcade à la destruction du Boss (décroissance quadratique). */
export function bossKillFlashAlpha(now: number): number {
  if (!bossKill.active) return 0
  const t = (now - bossKill.start) / F.bossKillFlashMs
  if (t < 0 || t >= 1) return 0
  const rem = 1 - t
  return F.bossKillFlashAlpha * rem * rem
}

/** Opacité 0..1 de la barre de PV du Boss flashant « 0% » juste après sa destruction. */
export function bossKillBarAlpha(now: number): number {
  if (!bossKill.active) return 0
  const t = (now - bossKill.start) / F.bossKillBarMs
  if (t < 0 || t >= 1) return 0
  return 1 - t
}

// ------------------------------------------------------------------ transition de vague & arrivée du Boss (visuel seul)

export const wavePulse = { active: false, start: -1e9 }

/** Déclenche le balayage néon sur la grille à l'annonce d'une nouvelle vague (visuel seul). */
export function triggerWavePulse(now: number): void {
  wavePulse.active = true
  wavePulse.start = now
}

/** Avancement 0..1 du balayage de vague, ou -1 si terminé/inactif. */
export function wavePulseProgress(now: number): number {
  if (!wavePulse.active) return -1
  const t = (now - wavePulse.start) / F.wavePulseMs
  if (t < 0 || t >= 1) {
    if (t >= 1) wavePulse.active = false
    return -1
  }
  return t
}

/** Position X (en cases) du front de balayage de vague, parcourant le plateau de droite (span) à gauche (0). */
export function wavePulseSweepX(progress: number, span: number): number {
  const clamped = progress <= 0 ? 0 : progress >= 1 ? 1 : progress
  const eased = 1 - (1 - clamped) * (1 - clamped)
  return span * (1 - eased)
}

export const bossSpawn = { active: false, lane: 0, x: 0, start: -1e9 }

/** Déclenche la séquence d'arrivée du Boss (couloir lumineux, faisceau warp, portail et particules ; visuel seul). */
export function triggerBossSpawn(lane: number, x: number, now: number): void {
  bossSpawn.active = true
  bossSpawn.lane = lane
  bossSpawn.x = x
  bossSpawn.start = now
  spawnParticles(x, lane + 0.5, F.bossSpawnParticles, 'boss', now, F.particleSpeed * 1.15)
}

/** Avancement 0..1 de l'animation d'arrivée du Boss, ou -1 si terminée/inactive. */
export function bossSpawnProgress(now: number): number {
  if (!bossSpawn.active) return -1
  const t = (now - bossSpawn.start) / F.bossSpawnMs
  if (t < 0 || t >= 1) {
    if (t >= 1) bossSpawn.active = false
    return -1
  }
  return t
}

/** Avancement 0..1 de la i-ème onde de portail à l'arrivée du Boss, ou -1 avant son départ / après sa fin. */
export function bossSpawnWaveProgress(now: number, waveIndex: number): number {
  if (!bossSpawn.active || waveIndex < 0 || waveIndex >= F.bossSpawnWaveCount) return -1
  const elapsed = now - (bossSpawn.start + waveIndex * F.bossSpawnWaveStepMs)
  if (elapsed < 0 || elapsed >= F.bossSpawnWaveDurationMs) return -1
  return elapsed / F.bossSpawnWaveDurationMs
}

/** Intensité 0..bossSpawnBorderAlpha de la bordure d'alerte arcade à l'arrivée du Boss (2 pulsations décroissantes). */
export function bossSpawnBorderAlpha(now: number): number {
  const prog = bossSpawnProgress(now)
  if (prog < 0) return 0
  const pulse = 0.35 + 0.65 * Math.abs(Math.sin(prog * Math.PI * 2))
  return F.bossSpawnBorderAlpha * (1 - prog) * pulse
}

// ------------------------------------------------------------------ fin de vague repoussée & célébration de Victoire (visuel seul)

export const waveClear = { active: false, start: -1e9 }

/** Déclenche le balayage défensif (gauche → droite) lorsqu'une vague est repoussée (visuel seul). */
export function triggerWaveClear(now: number): void {
  waveClear.active = true
  waveClear.start = now
}

/** Avancement 0..1 du balayage de vague repoussée, ou -1 si terminé/inactif. */
export function waveClearProgress(now: number): number {
  if (!waveClear.active) return -1
  const t = (now - waveClear.start) / F.waveClearMs
  if (t < 0 || t >= 1) {
    if (t >= 1) waveClear.active = false
    return -1
  }
  return t
}

/** Position X (en cases) du front défensif, parcourant le plateau de la base (0) vers la droite (span). */
export function waveClearSweepX(progress: number, span: number): number {
  const clamped = progress <= 0 ? 0 : progress >= 1 ? 1 : progress
  const eased = 1 - (1 - clamped) * (1 - clamped)
  return span * eased
}

export const victoryFx = { active: false, start: -1e9, cx: 4.5, cy: 2.5 }

/** Avancement 0..1 de la célébration de Victoire, ou -1 si terminée/inactive. */
export function victoryProgress(now: number): number {
  if (!victoryFx.active) return -1
  const t = (now - victoryFx.start) / F.victoryFxMs
  if (t < 0 || t >= 1) {
    if (t >= 1) victoryFx.active = false
    return -1
  }
  return t
}

/** Avancement 0..1 de la i-ème onde de célébration de Victoire, ou -1 avant son départ / après sa fin. */
export function victoryWaveProgress(now: number, waveIndex: number): number {
  if (!victoryFx.active || waveIndex < 0 || waveIndex >= F.victoryWaveCount) return -1
  const elapsed = now - (victoryFx.start + waveIndex * F.victoryWaveStepMs)
  if (elapsed < 0 || elapsed >= F.victoryWaveDurationMs) return -1
  return elapsed / F.victoryWaveDurationMs
}

/** Intensité 0..victoryFlashAlpha du bref flash doré au déclenchement de la Victoire (décroissance quadratique). */
export function victoryFlashAlpha(now: number): number {
  if (!victoryFx.active) return 0
  const t = (now - victoryFx.start) / F.victoryFlashMs
  if (t < 0 || t >= 1) return 0
  const rem = 1 - t
  return F.victoryFlashAlpha * rem * rem
}

/** Intensité 0..victoryBorderAlpha du cadre arcade pulsé en bord d'écran pendant la Victoire. */
export function victoryBorderAlpha(now: number): number {
  const prog = victoryProgress(now)
  if (prog < 0) return 0
  const pulse = 0.45 + 0.55 * Math.abs(Math.sin(prog * Math.PI * 2.5))
  return F.victoryBorderAlpha * (1 - prog * 0.45) * pulse
}

// ------------------------------------------------------------------ remise à zéro (nouvelle partie)

export function resetFx(): void {
  for (const p of particles) p.active = false
  for (const r of rings) r.active = false
  for (const p of popups) p.active = false
  streak.count = 0
  streak.lastKillAt = -1e9
  streak.bannerAt = -1e9
  streak.best = 0
  shakeState.start = -1e9
  shakeState.ms = 0
  shakeState.amp = 0
  tracked.clear()
  cancelRecycleHold()
  cancelCellPress()
  cellDeny.until = -1e9
  bossHud.bossId = -1
  bossHud.ratio = 1
  bossHud.trail = 1
  bossHud.lastNow = -1e9
  bossHud.hitUntil = -1e9
  bossKill.active = false
  bossKill.start = -1e9
  wavePulse.active = false
  wavePulse.start = -1e9
  bossSpawn.active = false
  bossSpawn.start = -1e9
  waveClear.active = false
  waveClear.start = -1e9
  victoryFx.active = false
  victoryFx.start = -1e9
  particleCursor = 0
}
