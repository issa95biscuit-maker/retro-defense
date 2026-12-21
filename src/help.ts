import AsyncStorage from '@react-native-async-storage/async-storage'
import { GAME_CONFIG } from './game/config'
import type { RobotType } from './game/types'
import { themeColor, type ColorKey } from './theme'

/**
 * Aide « Comment jouer » : 4 cartes courtes (robots, énergie, base/recyclage, Cockpit) +
 * fiches visuelles des robots et légende des aliens, rouvrables depuis l'accueil et les Réglages.
 * Ouverte automatiquement une seule fois (1er lancement), drapeau AsyncStorage `rd:help-seen:v1`.
 * Purement informatif : aucun effet sur le jeu ni sur le score.
 */
export interface HelpCard {
  title: string
  body: string
  tone: 'accent' | 'warn' | 'danger' | 'magenta'
}

export const HELP_CARDS: readonly HelpCard[] = [
  {
    title: '1 · POSE DES ROBOTS',
    body: 'Choisis un robot dans la barre, puis touche une case libre de la grille. Le Laser tire sur les aliens de sa ligne, le Bouclier les bloque.',
    tone: 'accent',
  },
  {
    title: '2 · ÉNERGIE ⚡',
    body: 'Chaque robot coûte de l’énergie. Les Générateurs en produisent : pose-les tôt pour construire plus vite.',
    tone: 'warn',
  },
  {
    title: '3 · DÉFENDS LA BASE',
    body: 'Les aliens ne doivent pas atteindre ta base. Appui long sur un robot : recycler (+50 % de son coût).',
    tone: 'danger',
  },
  {
    title: '4 · MODE COCKPIT',
    body: 'À mi-partie ou sur le Boss, entre dans le Cockpit : la défense se met en pause 15 s et tes tirs en 1re personne donnent des points bonus.',
    tone: 'magenta',
  },
]

export interface HelpRobotGuide {
  type: RobotType
  name: string
  cost: number
  role: string
  colorKey: 'generator' | 'laser' | 'shield'
}

/** Fiches courtes des 3 robots dérivées directement de GAME_CONFIG (aucun nombre magique). */
export const HELP_ROBOTS: readonly HelpRobotGuide[] = [
  {
    type: 'generator',
    name: 'Générateur',
    cost: GAME_CONFIG.robots.generator.cost,
    role: `+${GAME_CONFIG.robots.generator.energyAmount} ⚡ toutes les ${GAME_CONFIG.robots.generator.intervalSec} s`,
    colorKey: 'generator',
  },
  {
    type: 'laser',
    name: 'Laser',
    cost: GAME_CONFIG.robots.laser.cost,
    role: `${GAME_CONFIG.robots.laser.damagePerSec} dégâts/s sur sa ligne`,
    colorKey: 'laser',
  },
  {
    type: 'shield',
    name: 'Bouclier',
    cost: GAME_CONFIG.robots.shield.cost,
    role: `${GAME_CONFIG.robots.shield.hp} PV · bloque les aliens`,
    colorKey: 'shield',
  },
]

export interface HelpAlienGuide {
  id: 'fast' | 'tank' | 'flyer' | 'boss'
  /** Symbole géométrique doublant la couleur (lisible en mode daltonien). */
  symbol: '●' | '■' | '▲' | '★'
  name: string
  trait: string
  colorKey: 'fast' | 'tank' | 'flyer' | 'boss'
}

/** Légende visuelle des 4 types d'aliens (symboles cohérents avec l'accueil et la grille). */
export const HELP_ALIENS: readonly HelpAlienGuide[] = [
  { id: 'fast', symbol: '●', name: 'Rapide', trait: 'Vitesse élevée', colorKey: 'fast' },
  { id: 'tank', symbol: '■', name: 'Tank', trait: 'Très robuste', colorKey: 'tank' },
  { id: 'flyer', symbol: '▲', name: 'Volant', trait: 'Saute 1 bouclier', colorKey: 'flyer' },
  { id: 'boss', symbol: '★', name: 'Boss', trait: 'Rug Mothership', colorKey: 'boss' },
]

/** Couleur résolue d'une carte ou légende selon le mode daltonien (visuel seul). */
export function helpToneColor(key: ColorKey, colorblind: boolean): string {
  return themeColor(key, colorblind)
}

const KEY = 'rd:help-seen:v1'

/** Pur : ouvrir l'aide automatiquement seulement si elle n'a jamais été vue. */
export function shouldAutoShowHelp(seenRaw: string | null): boolean {
  return seenRaw !== '1'
}

/** Ne lève jamais : sans stockage lisible, pas d'ouverture automatique (l'aide reste accessible à la main). */
export async function loadShouldAutoShowHelp(): Promise<boolean> {
  try {
    return shouldAutoShowHelp(await AsyncStorage.getItem(KEY))
  } catch {
    return false
  }
}

export async function markHelpSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, '1')
  } catch {
    // reste non persisté
  }
}
