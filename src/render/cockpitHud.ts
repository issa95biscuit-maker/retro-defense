import { COCKPIT_CONFIG } from '@/src/game/cockpit'
import type { ColorKey } from '@/src/theme'

/** Snapshot léger lu par le HUD du mode Cockpit (lecture seule, sans impact sur le score). */
export interface CockpitHudData {
  /** Temps restant en dixièmes de seconde. */
  left: number
  /** Durée totale de la session en secondes (par défaut COCKPIT_CONFIG.durationSec). */
  durationSec?: number
  points: number
  hits: number
  misses: number
  bossHits: number
  penalty: number
  over: boolean
}

export interface CockpitStatTile {
  id: string
  label: string
  value: string
  tone: ColorKey
}

export interface CockpitBadge {
  text: string
  tone: ColorKey
}

/** Fraction [0, 1] du temps restant dans la session Cockpit, pour la jauge du HUD. */
export function cockpitTimeProgress(
  leftTenths: number,
  durationSec: number = COCKPIT_CONFIG.durationSec,
): number {
  if (!Number.isFinite(leftTenths) || !Number.isFinite(durationSec) || durationSec <= 0) return 0
  const totalTenths = durationSec * 10
  return Math.max(0, Math.min(1, leftTenths / totalTenths))
}

/** Précision affichée au résumé Cockpit : « n/d » si aucun tir n'a été effectué. */
export function cockpitAccuracyLabel(hits: number, misses: number): string {
  const h = Number.isFinite(hits) && hits > 0 ? hits : 0
  const m = Number.isFinite(misses) && misses > 0 ? misses : 0
  const total = h + m
  if (total <= 0) return 'n/d'
  return `${Math.round((h / total) * 100)} %`
}

/** Vrai si le Rug Mothership était présent et a été abattu pendant le Cockpit. */
export function cockpitBossDown(boss: boolean, bossHits: number): boolean {
  return boss && Number.isFinite(bossHits) && bossHits >= COCKPIT_CONFIG.mothership.hp
}

/** Pastille de mise en valeur sur la carte de fin de Cockpit (visuel seul). */
export function cockpitSummaryBadge(hud: CockpitHudData, boss: boolean): CockpitBadge | null {
  if (cockpitBossDown(boss, hud.bossHits)) return { text: 'BOSS ABATTU', tone: 'boss' }
  if (hud.penalty === 0 && hud.hits > 0) return { text: 'SANS BRÈCHE', tone: 'accent' }
  return null
}

/** Tuiles statistiques pour les cartes Pause et Fin du mode Cockpit. */
export function cockpitStats(hud: CockpitHudData, mode: 'pause' | 'end'): CockpitStatTile[] {
  if (mode === 'pause') {
    const timeTone: ColorKey = hud.left <= 30 ? 'danger' : 'text'
    return [
      { id: 'time', label: 'TEMPS', value: `${(hud.left / 10).toFixed(1)} s`, tone: timeTone },
      { id: 'points', label: 'POINTS', value: `+${hud.points}`, tone: 'accent' },
      { id: 'hits', label: 'TOUCHÉS', value: `${hud.hits}`, tone: 'text' },
      {
        id: 'penalty',
        label: 'ÉNERGIE',
        value: `-${hud.penalty} ⚡`,
        tone: hud.penalty > 0 ? 'danger' : 'textDim',
      },
    ]
  }
  const hasShots = hud.hits + hud.misses > 0
  return [
    { id: 'points', label: 'POINTS', value: `+${hud.points}`, tone: 'accent' },
    { id: 'hits', label: 'TOUCHÉS', value: `${hud.hits}`, tone: 'text' },
    {
      id: 'accuracy',
      label: 'PRÉCISION',
      value: cockpitAccuracyLabel(hud.hits, hud.misses),
      tone: hasShots ? 'accent' : 'textDim',
    },
    {
      id: 'penalty',
      label: 'ÉNERGIE',
      value: `-${hud.penalty} ⚡`,
      tone: hud.penalty > 0 ? 'danger' : 'accent',
    },
  ]
}
