import type { RobotType } from '@/src/game/types'

/** Clés des formes unitaires de skiaKit (getShapes) utilisées par les pictogrammes. */
export type IconShapeKey = 'generator' | 'generatorCore' | 'laser' | 'laserEye' | 'shield' | 'shieldMarks'

export interface IconLayer {
  shape: IconShapeKey
  /** 'fill' = remplissage (opacité `opacity`), 'stroke' = contour. */
  style: 'fill' | 'stroke'
  opacity: number
}

/**
 * Couches du pictogramme de chaque robot dans la palette : silhouette pâle + contour + détail,
 * les mêmes formes que sur la grille pour que le joueur relie le bouton au robot posé.
 * Purement visuel : n'intervient ni dans le moteur ni dans le score.
 */
export const ROBOT_ICON_LAYERS: Record<RobotType, readonly IconLayer[]> = {
  generator: [
    { shape: 'generator', style: 'fill', opacity: 0.22 },
    { shape: 'generator', style: 'stroke', opacity: 1 },
    { shape: 'generatorCore', style: 'fill', opacity: 1 },
  ],
  laser: [
    { shape: 'laser', style: 'fill', opacity: 0.22 },
    { shape: 'laser', style: 'stroke', opacity: 1 },
    { shape: 'laserEye', style: 'fill', opacity: 1 },
  ],
  shield: [
    { shape: 'shield', style: 'fill', opacity: 0.22 },
    { shape: 'shield', style: 'stroke', opacity: 1 },
    { shape: 'shieldMarks', style: 'stroke', opacity: 1 },
  ],
}

/** Demi-étendue max des formes unitaires (antenne du générateur : 0,46) + marge pour le trait. */
export const ICON_HALF_EXTENT = 0.5

/**
 * Échelle à appliquer aux formes unitaires (centrées sur 0) pour tenir dans un carré de `sizePx`.
 * 0 si la taille est invalide (rien n'est dessiné).
 */
export function iconScale(sizePx: number): number {
  if (!Number.isFinite(sizePx) || sizePx <= 0) return 0
  return sizePx / (2 * ICON_HALF_EXTENT)
}
