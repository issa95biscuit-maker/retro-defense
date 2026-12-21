import AsyncStorage from '@react-native-async-storage/async-storage'
import { GAME_CONFIG } from './game/config'
import type { RobotType } from './game/types'
import { themeColor, type ColorKey } from './theme'

/**
 * Aide « Comment jouer » : 4 cartes courtes (robots, énergie, base/recyclage, Cockpit) +
 * fiches visuelles des robots, légende des aliens et contrôles rapides, rouvrables depuis
 * l'accueil et les Réglages.
 * Ouverte automatiquement une seule fois (1er lancement), drapeau AsyncStorage `rd:help-seen:v1`.
 * Purement informatif : aucun effet sur le jeu ni sur le score.
 */
export interface HelpPill {
  id: 'grid' | 'energy' | 'recycle' | 'colorblind'
  label: string
  tone: 'accent' | 'warn' | 'up' | 'gold'
}

/** Pastilles de résumé de l'en-tête, dérivées directement de GAME_CONFIG (visuel seul). */
export function helpSummaryPills(colorblind: boolean): HelpPill[] {
  const refundPct = Math.round(GAME_CONFIG.recycleRefundRatio * 100)
  const pills: HelpPill[] = [
    { id: 'grid', label: `GRILLE ${GAME_CONFIG.grid.lanes}×${GAME_CONFIG.grid.cols}`, tone: 'accent' },
    { id: 'energy', label: `⚡ ${GAME_CONFIG.energy.start} AU DÉPART`, tone: 'warn' },
    { id: 'recycle', label: `RECYCLAGE +${refundPct} %`, tone: 'up' },
  ]
  if (colorblind) pills.push({ id: 'colorblind', label: 'DALTONIEN', tone: 'gold' })
  return pills
}

export interface HelpCard {
  step: '01' | '02' | '03' | '04'
  icon: string
  title: string
  body: string
  tone: 'accent' | 'warn' | 'danger' | 'magenta'
}

export const HELP_CARDS: readonly HelpCard[] = [
  {
    step: '01',
    icon: '▣',
    title: '1 · POSE DES ROBOTS',
    body: 'Choisis un robot dans la barre, puis touche une case libre de la grille. Le Laser tire sur les aliens de sa ligne, le Bouclier les bloque.',
    tone: 'accent',
  },
  {
    step: '02',
    icon: '⚡',
    title: '2 · ÉNERGIE ⚡',
    body: 'Chaque robot coûte de l’énergie. Les Générateurs en produisent : pose-les tôt pour construire plus vite.',
    tone: 'warn',
  },
  {
    step: '03',
    icon: '◆',
    title: '3 · DÉFENDS LA BASE',
    body: 'Les aliens ne doivent pas atteindre ta base. Appui long sur un robot : recycler (+50 % de son coût).',
    tone: 'danger',
  },
  {
    step: '04',
    icon: '◎',
    title: '4 · MODE COCKPIT',
    body: 'À mi-partie ou sur le Boss, entre dans le Cockpit : la défense se met en pause 15 s et tes tirs en 1re personne donnent des points bonus.',
    tone: 'magenta',
  },
]

export interface HelpRobotGuide {
  type: RobotType
  name: string
  cost: number
  hp: number
  cooldownSec: number
  refund: number
  role: string
  colorKey: 'generator' | 'laser' | 'shield'
}

function recycleRefund(cost: number): number {
  return Math.floor(cost * GAME_CONFIG.recycleRefundRatio)
}

/** Fiches courtes des 3 robots dérivées directement de GAME_CONFIG (aucun nombre magique). */
export const HELP_ROBOTS: readonly HelpRobotGuide[] = [
  {
    type: 'generator',
    name: 'Générateur',
    cost: GAME_CONFIG.robots.generator.cost,
    hp: GAME_CONFIG.robots.generator.hp,
    cooldownSec: GAME_CONFIG.robots.generator.cooldownSec,
    refund: recycleRefund(GAME_CONFIG.robots.generator.cost),
    role: `+${GAME_CONFIG.robots.generator.energyAmount} ⚡ toutes les ${GAME_CONFIG.robots.generator.intervalSec} s`,
    colorKey: 'generator',
  },
  {
    type: 'laser',
    name: 'Laser',
    cost: GAME_CONFIG.robots.laser.cost,
    hp: GAME_CONFIG.robots.laser.hp,
    cooldownSec: GAME_CONFIG.robots.laser.cooldownSec,
    refund: recycleRefund(GAME_CONFIG.robots.laser.cost),
    role: `${GAME_CONFIG.robots.laser.damagePerSec} dégâts/s sur sa ligne`,
    colorKey: 'laser',
  },
  {
    type: 'shield',
    name: 'Bouclier',
    cost: GAME_CONFIG.robots.shield.cost,
    hp: GAME_CONFIG.robots.shield.hp,
    cooldownSec: GAME_CONFIG.robots.shield.cooldownSec,
    refund: recycleRefund(GAME_CONFIG.robots.shield.cost),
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
  baseHp: number
  colorKey: 'fast' | 'tank' | 'flyer' | 'boss'
}

/** Légende visuelle des 4 types d'aliens (symboles cohérents avec l'accueil et la grille). */
export const HELP_ALIENS: readonly HelpAlienGuide[] = [
  {
    id: 'fast',
    symbol: '●',
    name: 'Rapide',
    trait: 'Vitesse élevée',
    baseHp: GAME_CONFIG.aliens.fast.baseHp,
    colorKey: 'fast',
  },
  {
    id: 'tank',
    symbol: '■',
    name: 'Tank',
    trait: 'Très robuste',
    baseHp: GAME_CONFIG.aliens.tank.baseHp,
    colorKey: 'tank',
  },
  {
    id: 'flyer',
    symbol: '▲',
    name: 'Volant',
    trait: 'Saute 1 bouclier',
    baseHp: GAME_CONFIG.aliens.flyer.baseHp,
    colorKey: 'flyer',
  },
  {
    id: 'boss',
    symbol: '★',
    name: 'Boss',
    trait: 'Rug Mothership',
    baseHp: GAME_CONFIG.aliens.boss.baseHp,
    colorKey: 'boss',
  },
]

export interface HelpControl {
  id: 'speed' | 'recycle' | 'pause'
  badge: string
  label: string
  tone: 'accent' | 'warn' | 'magenta'
}

/** Raccourcis et gestes clés en partie. */
export const HELP_CONTROLS: readonly HelpControl[] = [
  { id: 'speed', badge: '▶▶ ×2', label: 'Accélère la partie', tone: 'accent' },
  { id: 'recycle', badge: 'APPUI LONG', label: 'Recycle un robot (+50 %)', tone: 'warn' },
  { id: 'pause', badge: '⏸ PAUSE', label: 'Met en pause ou quitte', tone: 'magenta' },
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
