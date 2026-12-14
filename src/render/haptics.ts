import * as Haptics from 'expo-haptics'

/** Retour haptique « fire and forget » (jamais d'erreur remontée : certains appareils n'ont pas de vibreur). */
const safe = (p: Promise<void>) => {
  p.catch(() => undefined)
}

export const haptic = {
  placed: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  killed: () => safe(Haptics.selectionAsync()),
  robotDestroyed: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  boss: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  victory: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  defeat: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  denied: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  hit: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  breach: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
}
