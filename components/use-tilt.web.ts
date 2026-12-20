import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'

/**
 * Web : pas de gyroscope fiable. Parallaxe légère au pointeur (souris / trackpad),
 * sinon 0. Qualité Basse : désactivé comme sur Android.
 */
export function useTilt(enabled: boolean) {
  const x = useSharedValue(0)
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    let smooth = 0
    const onMove = (e: PointerEvent) => {
      const v = Math.max(-1, Math.min(1, (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1))
      smooth += (v - smooth) * 0.15
      x.set(smooth)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [enabled, x])
  return x
}
