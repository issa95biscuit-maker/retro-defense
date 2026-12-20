import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * Aide « Comment jouer » : 4 cartes courtes (robots, énergie, base/recyclage, Cockpit),
 * rouvrables depuis l'accueil et les Réglages.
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
