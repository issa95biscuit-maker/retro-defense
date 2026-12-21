import AsyncStorage from '@react-native-async-storage/async-storage'
import type { TextSize } from './theme'

export type { TextSize } from './theme'

/**
 * Réglages persistés (AsyncStorage). Lecture synchrone via getSettings() après loadSettings().
 * Ne lève jamais : en cas d'erreur de stockage, on garde les valeurs par défaut en mémoire.
 */
export type Quality = 'high' | 'low'
export interface Settings {
  haptics: boolean
  /** Qualité graphique : 'low' coupe les effets coûteux (brouillard, halos, horizon animé, reflets). */
  quality: Quality
  /** Effets sonores. */
  sound: boolean
  /** Musique de fond. */
  music: boolean
  /** Mode daltonien : palette à fort contraste (bleu / orange, aliens et variations distincts). */
  colorblind: boolean
  /** Taille de police de l'interface : 'large' agrandit les textes (+20 %) sans toucher au score. */
  textSize: TextSize
}

export interface SettingsPill {
  id: 'audio' | 'quality' | 'colorblind' | 'textSize'
  label: string
  tone: 'up' | 'warn' | 'gold' | 'dim'
}

const KEY = 'rd:settings:v1'
export const DEFAULT_SETTINGS: Settings = {
  haptics: true,
  quality: 'high',
  sound: true,
  music: true,
  colorblind: false,
  textSize: 'normal',
}
let current: Settings = { ...DEFAULT_SETTINGS }
const listeners = new Set<(s: Settings) => void>()

export function getSettings(): Settings {
  return current
}

export function subscribeSettings(fn: (s: Settings) => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Vrai si tous les réglages correspondent aux valeurs par défaut (affichage seul). */
export function isDefaultSettings(s: Settings): boolean {
  return (
    s.haptics === DEFAULT_SETTINGS.haptics &&
    s.quality === DEFAULT_SETTINGS.quality &&
    s.sound === DEFAULT_SETTINGS.sound &&
    s.music === DEFAULT_SETTINGS.music &&
    s.colorblind === DEFAULT_SETTINGS.colorblind &&
    s.textSize === DEFAULT_SETTINGS.textSize
  )
}

/** Pastilles de résumé affichées en tête de l'écran Réglages (affichage seul). */
export function settingsSummaryPills(s: Settings): SettingsPill[] {
  const audioLabel =
    s.sound && s.music ? '♪ AUDIO ON' : s.sound ? '♪ EFFETS' : s.music ? '♫ MUSIQUE' : '♪ MUET'
  const pills: SettingsPill[] = [
    { id: 'audio', label: audioLabel, tone: s.sound || s.music ? 'up' : 'dim' },
    { id: 'quality', label: s.quality === 'high' ? '◆ HD' : '◇ ÉCO', tone: s.quality === 'high' ? 'up' : 'warn' },
  ]
  if (s.colorblind) pills.push({ id: 'colorblind', label: '◐ DALTONIEN', tone: 'up' })
  if (s.textSize === 'large') pills.push({ id: 'textSize', label: 'Aa+ GRANDE', tone: 'gold' })
  return pills
}

/** Lecture tolérante : chaque champ invalide reprend sa valeur par défaut. */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const p = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>
    const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
    return {
      haptics: bool(p.haptics, DEFAULT_SETTINGS.haptics),
      quality: p.quality === 'low' || p.quality === 'high' ? p.quality : DEFAULT_SETTINGS.quality,
      sound: bool(p.sound, DEFAULT_SETTINGS.sound),
      music: bool(p.music, DEFAULT_SETTINGS.music),
      colorblind: bool(p.colorblind, DEFAULT_SETTINGS.colorblind),
      textSize: p.textSize === 'large' || p.textSize === 'normal' ? p.textSize : DEFAULT_SETTINGS.textSize,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    if (raw) {
      current = parseSettings(raw)
      listeners.forEach((l) => l(current))
    }
  } catch {
    // défauts
  }
  return current
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  current = { ...current, ...patch }
  listeners.forEach((l) => l(current))
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // reste en mémoire
  }
}
