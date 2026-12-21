import * as Haptics from 'expo-haptics'
import { getSettings } from '@/src/settings'
import { createHapticGate, type GatedHaptic } from './hapticGate'

/** Retour haptique « fire and forget » (désactivable dans Réglages ; jamais d'erreur remontée). */
const safe = (fn: () => Promise<void>) => {
  if (!getSettings().haptics) return
  try {
    fn().catch(() => undefined)
  } catch {
    // appareil sans vibreur
  }
}

const gate = createHapticGate()
/** Comme safe, mais ignore la vibration si le même type vient d'en jouer une (rafales). */
const gated = (kind: GatedHaptic, fn: () => Promise<void>) => {
  if (!getSettings().haptics || !gate(kind, Date.now())) return
  safe(fn)
}

export const haptic = {
  tap: () => gated('tap', () => Haptics.selectionAsync()),
  placed: () => gated('placed', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  killed: () => gated('killed', () => Haptics.selectionAsync()),
  robotDestroyed: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  boss: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  victory: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  defeat: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  denied: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  hit: () => gated('hit', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  breach: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  test: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
}
