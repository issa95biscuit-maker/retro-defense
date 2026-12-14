import { Accelerometer } from 'expo-sensors'
import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'

/**
 * Parallaxe gyroscopique (accueil uniquement, qualité Haute) : inclinaison du téléphone lissée (passe-bas),
 * de -1 à 1, poussée dans une valeur partagée Reanimated (aucun re-rendu React).
 */
export function useTilt(enabled: boolean) {
  const x = useSharedValue(0)
  useEffect(() => {
    if (!enabled) return
    let sub: { remove: () => void } | null = null
    let alive = true
    let smooth = 0
    void Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !alive) return
        Accelerometer.setUpdateInterval(50)
        sub = Accelerometer.addListener((m) => {
          // paysage : l'axe y de l'accéléromètre suit l'inclinaison gauche/droite
          const v = Math.max(-1, Math.min(1, m.y * 2))
          smooth += (v - smooth) * 0.15
          x.set(smooth)
        })
      })
      .catch(() => undefined)
    return () => {
      alive = false
      sub?.remove()
    }
  }, [enabled, x])
  return x
}
