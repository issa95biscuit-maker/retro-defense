import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web/LoadSkiaWeb'
import { useEffect, useState, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { colors, fonts, sizes } from '@/src/theme'

/**
 * Charge CanvasKit avant d'importer les écrans qui dessinent avec Skia.
 * Sans ça, Skia.web lit global.CanvasKit encore vide.
 */
export function SkiaGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    LoadSkiaWeb({ locateFile: (file: string) => '/' + file })
      .then(() => {
        if (alive) setReady(true)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  if (failed) {
    return (
      <View
        style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}
      >
        <Text style={{ color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, textAlign: 'center' }}>
          Impossible de démarrer le rendu du jeu. Rechargez la page.
        </Text>
      </View>
    )
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm }}>CHARGEMENT...</Text>
      </View>
    )
  }
  return children
}
