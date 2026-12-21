import { GAME_CONFIG } from './config'
import { cooldownRemainingMs } from './engine'
import type { GameConfig, GameState, RobotType } from './types'
import { cockpitAvailable, needsPlacementHint, speedButtonPulse } from './view'

/** Données affichées par le HUD de l'écran de jeu (copie légère de l'état, recréée seulement quand elle change). */
export interface Hud {
  energy: number
  score: number
  kills: number
  wave: number
  totalWaves: number
  nextWaveSec: number
  paused: boolean
  speed: number
  status: GameState['status']
  cooldown: Record<RobotType, number> // dixièmes de seconde restants
  cockpitReady: boolean
  cockpitUsed: boolean
  bossOnField: boolean
  /** Aucun robot posé : on affiche l'aide du premier placement. */
  hint: boolean
  /** Le bouton de vitesse pulse pour se faire remarquer (attente de la 1re vague). */
  speedPulse: boolean
  /** Aliens encore à vaincre dans les vagues lancées : sur le terrain + pas encore apparus (boss compris). */
  aliensLeft: number
}

const cd = (s: GameState, t: RobotType) => Math.ceil(cooldownRemainingMs(s, t) / 100)
const nextWave = (s: GameState) => Math.max(Math.ceil((s.nextWaveTick - s.tick) / GAME_CONFIG.tickRate), 0)
const hasBoss = (s: GameState) => {
  for (const a of s.aliens) if (a.type === 'boss') return true
  return false
}

/** Aliens restants des vagues déjà lancées (sur le terrain + en attente d'apparition). Lecture seule. */
export const aliensLeft = (s: GameState): number => s.aliens.length + s.pending.length

type WaveInfo = Pick<Hud, 'wave' | 'totalWaves' | 'aliensLeft' | 'status' | 'nextWaveSec'>

/**
 * Vague repoussée : tous ses aliens sont vaincus et il reste au moins une vague à venir.
 * Moment calme où le joueur peut renforcer sa défense (affichage seulement, le moteur n'en sait rien).
 */
export const waveCleared = (h: WaveInfo): boolean =>
  h.status === 'playing' && h.wave > 0 && h.wave < h.totalWaves && h.aliensLeft === 0

/** Titre de la barre du haut : compte à rebours avant la 1re vague, puis avant chaque vague suivante une fois la précédente repoussée. */
export function waveTitle(h: WaveInfo): string {
  if (h.wave === 0) return `1RE VAGUE DANS ${h.nextWaveSec} S`
  if (waveCleared(h)) return `VAGUE ${h.wave + 1}/${h.totalWaves} DANS ${h.nextWaveSec} S`
  return `VAGUE ${h.wave}/${h.totalWaves}`
}

export function snapshot(s: GameState, cockpitUsed: boolean, speedUsed: boolean): Hud {
  return {
    energy: s.energy,
    score: s.score,
    kills: s.kills,
    wave: s.wavesStarted,
    totalWaves: s.level.waves.length,
    nextWaveSec: nextWave(s),
    paused: s.paused,
    speed: s.speed,
    status: s.status,
    cooldown: { generator: cd(s, 'generator'), laser: cd(s, 'laser'), shield: cd(s, 'shield') },
    cockpitReady: cockpitAvailable(s, cockpitUsed),
    cockpitUsed,
    bossOnField: hasBoss(s),
    hint: needsPlacementHint(s),
    speedPulse: speedButtonPulse(s, speedUsed),
    aliensLeft: aliensLeft(s),
  }
}

/** Clé de changement du HUD, calculée à partir d'un Hud déjà construit. */
export function hudKey(h: Hud): string {
  return [
    h.energy,
    h.score,
    h.wave,
    h.wave === 0 || h.wave >= h.totalWaves || h.aliensLeft === 0 ? h.nextWaveSec : 0,
    h.paused,
    h.speed,
    h.status,
    h.cooldown.generator,
    h.cooldown.laser,
    h.cooldown.shield,
    h.cockpitReady,
    h.cockpitUsed,
    h.bossOnField,
    h.hint,
    h.speedPulse,
    h.aliensLeft,
  ].join('|')
}

/**
 * Même clé que hudKey(snapshot(s, …)), sans créer d'objet ni de tableau : appelée à chaque image,
 * le Hud n'est construit que si la clé change.
 */
export function hudKeyFor(s: GameState, cockpitUsed: boolean, speedUsed: boolean): string {
  const w = s.wavesStarted
  const left = aliensLeft(s)
  const n = w === 0 || w >= s.level.waves.length || left === 0 ? nextWave(s) : 0
  return (
    s.energy +
    '|' +
    s.score +
    '|' +
    w +
    '|' +
    n +
    '|' +
    s.paused +
    '|' +
    s.speed +
    '|' +
    s.status +
    '|' +
    cd(s, 'generator') +
    '|' +
    cd(s, 'laser') +
    '|' +
    cd(s, 'shield') +
    '|' +
    cockpitAvailable(s, cockpitUsed) +
    '|' +
    cockpitUsed +
    '|' +
    hasBoss(s) +
    '|' +
    needsPlacementHint(s) +
    '|' +
    speedButtonPulse(s, speedUsed) +
    '|' +
    left
  )
}

const PALETTE: readonly RobotType[] = ['generator', 'laser', 'shield']

/** Robots posables tout de suite : assez d'énergie et recharge terminée (lecture seule du HUD). */
export function readyRobots(h: Hud, cfg: GameConfig = GAME_CONFIG): Record<RobotType, boolean> {
  const ok = (t: RobotType) => h.energy >= cfg.robots[t].cost && h.cooldown[t] <= 0
  return { generator: ok('generator'), laser: ok('laser'), shield: ok('shield') }
}

/**
 * Robots qui viennent de redevenir posables (non prêt → prêt), pour faire briller leur bouton dans la palette.
 * Rien au premier affichage (`prev` null) ni hors partie en cours. Affichage seulement : ne touche pas au jeu.
 */
export function newlyReady(
  prev: Record<RobotType, boolean> | null,
  next: Record<RobotType, boolean>,
  status: GameState['status'],
): RobotType[] {
  if (!prev || status !== 'playing') return []
  return PALETTE.filter((t) => next[t] && !prev[t])
}

/** Résumé court affiché sur l'écran de pause (vague, score, énergie). Affichage seulement. */
export function pauseSummary(h: Pick<Hud, 'wave' | 'totalWaves' | 'score' | 'energy'>): string {
  const wave = h.wave === 0 ? 'Préparation' : `Vague ${h.wave}/${h.totalWaves}`
  return `${wave} · Score ${h.score} · ⚡ ${h.energy}`
}

/** Fraction 0..1 de l'énergie disponible par rapport au coût d'un robot (jauge de palette, affichage seul). */
export function energyProgress(energy: number, cost: number): number {
  if (!Number.isFinite(cost) || cost <= 0) return 1
  if (!Number.isFinite(energy) || energy <= 0) return 0
  return Math.min(1, energy / cost)
}

/** Énergie manquante (entier >= 0) pour poser un robot, 0 si posable (affichage seul). */
export function energyDeficit(energy: number, cost: number): number {
  if (!Number.isFinite(cost) || cost <= 0) return 0
  const cur = Number.isFinite(energy) && energy > 0 ? energy : 0
  return Math.max(0, Math.ceil(cost - cur))
}

/** Progression 0..1 des vagues lancées (barre de progression du HUD et de la pause, affichage seul). */
export function waveProgress(h: Pick<Hud, 'wave' | 'totalWaves'>): number {
  if (!Number.isFinite(h.totalWaves) || h.totalWaves <= 0) return 0
  if (!Number.isFinite(h.wave) || h.wave <= 0) return 0
  return Math.min(1, h.wave / h.totalWaves)
}

export interface PauseStat {
  id: 'wave' | 'score' | 'kills' | 'energy'
  label: string
  value: string
  tone: 'accent' | 'gold' | 'danger' | 'generator'
}

/** Cartes statistiques affichées sur l'écran de pause (lecture seule, aucun impact sur le score). */
export function pauseStats(h: Pick<Hud, 'wave' | 'totalWaves' | 'score' | 'kills' | 'energy'>): PauseStat[] {
  return [
    { id: 'wave', label: 'VAGUE', value: h.wave === 0 ? 'Prép.' : `${h.wave}/${h.totalWaves}`, tone: 'accent' },
    { id: 'score', label: 'SCORE', value: String(h.score), tone: 'gold' },
    { id: 'kills', label: 'ÉLIMINÉS', value: String(h.kills), tone: 'danger' },
    { id: 'energy', label: 'ÉNERGIE', value: `⚡ ${h.energy}`, tone: 'generator' },
  ]
}

export interface TopBarAlienBadge {
  /** Forme géométrique (même convention que WaveBanner, lisible sans couleur pour daltoniens). */
  shape: '●' | '■' | '▲' | '◆'
  name: string
  colorKey: 'fast' | 'tank' | 'flyer' | 'boss'
}

/** Pastille alien (forme + nom + couleur thème) pour la barre du haut. null si absent/inconnu. Affichage seul. */
export function alienBadge(type: string | null | undefined): TopBarAlienBadge | null {
  switch (type) {
    case 'rapide':
    case 'fast':
      return { shape: '●', name: 'Rapide', colorKey: 'fast' }
    case 'tank':
      return { shape: '■', name: 'Tank', colorKey: 'tank' }
    case 'volant':
    case 'flyer':
      return { shape: '▲', name: 'Volant', colorKey: 'flyer' }
    case 'boss':
      return { shape: '◆', name: 'Boss', colorKey: 'boss' }
    default:
      return null
  }
}

export interface CockpitButtonInfo {
  title: string
  accessibilityLabel: string
}

/** Libellé et étiquette TalkBack exacts du bouton Cockpit selon son état. Affichage seul. */
export function cockpitButtonInfo(input: { ready: boolean; open: boolean; used: boolean }): CockpitButtonInfo {
  if (input.open) {
    return { title: 'COCKPIT', accessibilityLabel: 'Cockpit : mini-jeu de tir en cours' }
  }
  if (input.ready) {
    return { title: 'COCKPIT', accessibilityLabel: 'Cockpit : mini-jeu de tir prêt, toucher pour lancer' }
  }
  if (input.used) {
    return { title: 'COCKPIT ✓', accessibilityLabel: 'Cockpit : déjà utilisé pour cette partie' }
  }
  return {
    title: 'COCKPIT',
    accessibilityLabel: 'Cockpit : débloqué à la vague 2 ou à l’arrivée du boss',
  }
}

/** Couleur d'accent de la jauge de vague et du badge dans la barre du haut. Affichage seul. */
export function waveBarTone(h: WaveInfo & { bossOnField: boolean }): 'boss' | 'up' | 'accent' {
  if (h.bossOnField) return 'boss'
  if (waveCleared(h)) return 'up'
  return 'accent'
}

export interface PaletteItemState {
  status: 'ready' | 'poor' | 'cooldown'
  deficit: number
  progress: number
  /** Ex. "-25" si l'énergie manque, sinon null. */
  deficitLabel: string | null
  /** Ex. "1.5s" pendant la recharge, sinon null. */
  cooldownLabel: string | null
}

/** État visuel d'une carte de la palette (prêt, énergie manquante, recharge). Affichage seul. */
export function paletteItemState(input: { energy: number; cost: number; cooldown: number }): PaletteItemState {
  const deficit = energyDeficit(input.energy, input.cost)
  const poor = deficit > 0
  const progress = poor ? energyProgress(input.energy, input.cost) : 1
  const onCooldown = Number.isFinite(input.cooldown) && input.cooldown > 0
  const status = onCooldown ? 'cooldown' : poor ? 'poor' : 'ready'
  return {
    status,
    deficit,
    progress,
    deficitLabel: poor ? `-${deficit}` : null,
    cooldownLabel: onCooldown ? `${(input.cooldown / 10).toFixed(1)}s` : null,
  }
}

export interface EnergyBarInfo {
  /** Vrai quand aucun des 3 robots n'est achetable avec l'énergie actuelle. */
  low: boolean
  affordable: Record<RobotType, boolean>
  affordableCount: number
  minCost: number
  /** 0..1 : progression vers le robot le moins cher quand low, sinon 1. */
  progressToNext: number
}

/** Résumé visuel du bloc énergie de la palette (pastilles d'accès et jauge). Affichage seul. */
export function energyBarInfo(energy: number, cfg: GameConfig = GAME_CONFIG): EnergyBarInfo {
  const cur = Number.isFinite(energy) && energy > 0 ? energy : 0
  const affordable: Record<RobotType, boolean> = {
    generator: cur >= cfg.robots.generator.cost,
    laser: cur >= cfg.robots.laser.cost,
    shield: cur >= cfg.robots.shield.cost,
  }
  const affordableCount = PALETTE.filter((r) => affordable[r]).length
  const minCost = Math.min(cfg.robots.generator.cost, cfg.robots.laser.cost, cfg.robots.shield.cost)
  const low = affordableCount === 0
  return {
    low,
    affordable,
    affordableCount,
    minCost,
    progressToNext: low ? energyProgress(cur, minCost) : 1,
  }
}

export interface EndOverlayInfo {
  title: 'VICTOIRE !' | 'PERCÉ !'
  badge: '★ VICTOIRE' | '✕ DÉFAITE'
  subtitle: string
  meta: string
  tone: 'accent' | 'danger'
  accessibilityLabel: string
}

/** Carte de transition affichée sur la grille juste avant l'écran de résultats (null en cours de partie). Affichage seul. */
export function endOverlayInfo(
  h: Pick<Hud, 'status' | 'wave' | 'totalWaves' | 'score' | 'kills'>,
): EndOverlayInfo | null {
  if (h.status === 'playing') return null
  const victory = h.status === 'victory'
  const title = victory ? 'VICTOIRE !' : 'PERCÉ !'
  const badge = victory ? '★ VICTOIRE' : '✕ DÉFAITE'
  const subtitle = victory ? 'Toutes les vagues repoussées' : 'Un alien a percé la base'
  const meta = `Vagues ${h.wave}/${h.totalWaves} · ${h.score} PTS · ${h.kills} élim.`
  return {
    title,
    badge,
    subtitle,
    meta,
    tone: victory ? 'accent' : 'danger',
    accessibilityLabel: `${title} ${subtitle}. ${meta}`,
  }
}

/** Fraction 0..1 des vagues atteintes sur l'écran de résultats (affichage seul). */
export function resultWaveRatio(waves: number, totalWaves: number): number {
  if (!Number.isFinite(totalWaves) || totalWaves <= 0) return 0
  if (!Number.isFinite(waves) || waves <= 0) return 0
  return Math.min(1, waves / totalWaves)
}
