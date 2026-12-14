import * as Haptics from 'expo-haptics'
import { getSettings } from '@/src/settings'

/** Retour haptique « fire and forget » (désactivable dans Réglages ; jamais d'erreur remontée). */
const safe = (fn: () => Promise<void>) => {
  if (!getSettings().haptics) return
  try {
    fn().catch(() => undefined)
  } catch {
    // appareil sans vibreur
  }
}

export const haptic = {
  tap: () => safe(() => Haptics.selectionAsync()),
  placed: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  killed: () => safe(() => Haptics.selectionAsync()),
  robotDestroyed: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  boss: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  victory: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  defeat: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  denied: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  hit: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  breach: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  test: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
}
