import { sizes, type ColorKey } from '@/src/theme'

/**
 * Retours visuels purs du mode Cockpit (sans dépendance Skia, testés avec Jest).
 * Pool de taille fixe : aucune allocation dans la boucle de rendu 60 fps.
 * Visuel seul : ne touche jamais à CockpitState ni au score.
 */
const K = sizes.cockpit

export interface CockpitBurst {
  active: boolean
  x: number
  y: number
  start: number
  duration: number
  radius: number
  color: ColorKey
  label: string
  big: boolean
}

export interface CockpitFx {
  /** Dernier tir (pixels) pour afficher les faisceaux laser et le viseur. */
  shotX: number
  shotY: number
  shotAt: number
  /** Dernière brèche (alien qui atteint l'écran : flash rouge/ambre + secousse). */
  breachAt: number
  breachPenalty: number
  /** Dernière destruction du Rug Mothership en Cockpit (flash amorti). */
  bossKillAt: number
  /** Pool fixe d'éclats d'impact + textes flottants (+30, +150, etc.). */
  bursts: CockpitBurst[]
  burstCursor: number
}

export function createCockpitFx(): CockpitFx {
  return {
    shotX: 0,
    shotY: 0,
    shotAt: -1e9,
    breachAt: -1e9,
    breachPenalty: 0,
    bossKillAt: -1e9,
    bursts: Array.from({ length: K.burstPool }, () => ({
      active: false,
      x: 0,
      y: 0,
      start: -1e9,
      duration: K.burstMs,
      radius: K.burstRadius,
      color: 'accent' as ColorKey,
      label: '',
      big: false,
    })),
    burstCursor: 0,
  }
}

export function recordCockpitShot(fx: CockpitFx, x: number, y: number, now: number): void {
  fx.shotX = x
  fx.shotY = y
  fx.shotAt = now
}

export function recordCockpitHit(
  fx: CockpitFx,
  x: number,
  y: number,
  label: string,
  color: ColorKey,
  big: boolean,
  now: number,
): void {
  const b = fx.bursts[fx.burstCursor]
  fx.burstCursor = (fx.burstCursor + 1) % fx.bursts.length
  b.active = true
  b.x = x
  b.y = y
  b.start = now
  b.duration = big ? K.bossBurstMs : K.burstMs
  b.radius = big ? K.bossBurstRadius : K.burstRadius
  b.color = color
  b.label = label
  b.big = big
  if (big) fx.bossKillAt = now
}

export function recordCockpitBreach(fx: CockpitFx, penalty: number, now: number): void {
  fx.breachAt = now
  fx.breachPenalty = penalty
}

/** Alpha [0..1] des faisceaux laser du tableau de bord vers le point touché. */
export function cockpitBeamAlpha(fx: CockpitFx, now: number): number {
  const age = now - fx.shotAt
  if (age < 0 || age >= K.beamMs) return 0
  return 1 - age / K.beamMs
}

/** Recul (en pixels) des canons jumeaux du tableau de bord juste après un tir. */
export function cockpitCannonRecoil(fx: CockpitFx, now: number): number {
  const a = cockpitBeamAlpha(fx, now)
  return a > 0 ? a * a * K.cannonRecoilPx : 0
}

/** Intensité [0..1] de l'alerte de proximité d'un alien sur le point de franchir le pare-brise. */
export function cockpitThreatIntensity(z: number, dangerZ: number = K.dangerZ): number {
  if (dangerZ <= 0 || z < 0 || z >= dangerZ) return 0
  return 1 - z / dangerZ
}

/** Opacité [0..bossKillFlashAlpha] du flash d'écran amorti lors de la destruction du Boss. */
export function cockpitBossFlashAlpha(fx: CockpitFx, now: number): number {
  const age = now - fx.bossKillAt
  if (age < 0 || age >= K.bossKillFlashMs) return 0
  const t = 1 - age / K.bossKillFlashMs
  return t * t * K.bossKillFlashAlpha
}

export interface BreachVisual {
  alpha: number
  shakeX: number
  shakeY: number
}

/** Calcule l'intensité du flash de brèche et la secousse (écrit dans `out` sans allocation). */
export function cockpitBreachVisual(fx: CockpitFx, now: number, out: BreachVisual): boolean {
  const age = now - fx.breachAt
  if (age < 0 || age >= K.breachMs) {
    out.alpha = 0
    out.shakeX = 0
    out.shakeY = 0
    return false
  }
  const t = 1 - age / K.breachMs
  const amp = K.breachShakePx * t * t
  out.alpha = t
  out.shakeX = Math.sin(age * 0.14) * amp
  out.shakeY = Math.cos(age * 0.19) * amp * 0.7
  return true
}

export interface BurstVisual {
  radius: number
  alpha: number
  flashAlpha: number
  popupY: number
}

/** État d'un éclat d'impact à l'instant `now`, ou false s'il est terminé (désactive le slot). */
export function cockpitBurstAt(b: CockpitBurst, now: number, out: BurstVisual): boolean {
  if (!b.active) return false
  const age = now - b.start
  if (age < 0 || age >= b.duration) {
    b.active = false
    return false
  }
  const p = age / b.duration
  const ease = 1 - (1 - p) * (1 - p)
  out.radius = b.radius * (0.25 + 0.75 * ease)
  out.alpha = 1 - p
  out.flashAlpha = p < 0.25 ? 1 - p / 0.25 : 0
  out.popupY = b.y - K.popupRisePx * ease
  return true
}
