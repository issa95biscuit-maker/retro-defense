import { useEffect, useState } from 'react'
import { Animated, StyleSheet, Text, View } from 'react-native'
import { NeonButton } from '@/components/neon-button'
import { colors, fonts, sizes, space } from '@/src/theme'

export type StateKind = 'loading' | 'error' | 'offline' | 'empty'

const TITLE: Record<StateKind, string> = {
  loading: 'CHARGEMENT',
  error: 'ERREUR',
  offline: 'HORS LIGNE',
  empty: 'AUCUN SCORE',
}
const TONE: Record<StateKind, string> = {
  loading: colors.accent,
  error: colors.danger,
  offline: colors.warn,
  empty: colors.magenta,
}

/** État vide / chargement / erreur / hors ligne dans le style arcade, avec bouton Réessayer. */
export function StateView({
  kind,
  message,
  onRetry,
  retryLabel = 'RÉESSAYER',
  title,
}: {
  kind: StateKind
  message?: string
  onRetry?: () => void
  retryLabel?: string
  title?: string
}) {
  const [blink] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (kind !== 'loading') {
      blink.setValue(1)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.25, duration: 500, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [kind, blink])
  const tone = TONE[kind]
  const heading = title ?? TITLE[kind]
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={heading + (message ? '. ' + message : '')}
    >
      <Animated.Text style={[styles.title, { color: tone, opacity: blink }]}>
        {kind === 'loading' ? heading + '...' : heading}
      </Animated.Text>
      {message ? <Text style={styles.msg}>{message}</Text> : null}
      {onRetry ? <NeonButton small title={retryLabel} variant="warn" onPress={onRetry} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl },
  title: { fontFamily: fonts.pixel, fontSize: sizes.pixel.md, letterSpacing: 1 },
  msg: { color: colors.textDim, fontSize: sizes.font.sm, textAlign: 'center' },
})
