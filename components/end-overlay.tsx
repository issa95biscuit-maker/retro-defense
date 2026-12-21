import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import { PixelTitle } from '@/components/pixel-title'
import { endOverlayInfo, type Hud } from '@/src/game/hud'
import { getSettings, subscribeSettings, type Settings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

interface Props {
  hud: Pick<Hud, 'status' | 'wave' | 'totalWaves' | 'score' | 'kills'>
}

/**
 * Carte arcade affichée brièvement sur la grille à la fin d'une partie (Victoire / Percé)
 * avant l'écran de résultats. Affichage seul : aucun impact sur le moteur ni le score.
 */
export function EndOverlay({ hud }: Props) {
  const [settings, setSettings] = useState<Settings>(getSettings)
  useEffect(() => subscribeSettings(setSettings), [])

  const info = endOverlayInfo(hud)
  if (!info) return null

  const toneColor = themeColor(info.tone, settings.colorblind)
  const animate = settings.quality === 'high'
  const subFont = scaledFont(sizes.font.md, settings.textSize)
  const metaFont = scaledFont(sizes.font.sm, settings.textSize)

  const card = (
    <View
      style={[styles.card, { borderColor: toneColor, borderTopColor: toneColor }]}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={info.accessibilityLabel}
    >
      <View style={[styles.badge, { borderColor: toneColor }]}>
        <Text style={[styles.badgeText, { color: toneColor }]}>{info.badge}</Text>
      </View>
      <PixelTitle size="xl" color={info.tone} style={{ color: toneColor, textShadowColor: toneColor }}>
        {info.title}
      </PixelTitle>
      <Text style={[styles.subtitle, { fontSize: subFont }]}>{info.subtitle}</Text>
      <View style={styles.metaPill}>
        <Text style={[styles.metaText, { fontSize: metaFont }]}>{info.meta}</Text>
      </View>
    </View>
  )

  return (
    <View pointerEvents="none" style={styles.overlay}>
      {animate ? <Animated.View entering={ZoomIn.duration(260)}>{card}</Animated.View> : card}
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  card: {
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderTopWidth: sizes.border * 2,
    borderRadius: sizes.radius,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    minWidth: 280,
    maxWidth: '92%',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: 2,
    backgroundColor: colors.bg,
  },
  badgeText: {
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
    letterSpacing: 1,
  },
  subtitle: {
    color: colors.text,
    fontWeight: '700',
    textAlign: 'center',
  },
  metaPill: {
    marginTop: space.xs,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  metaText: {
    color: colors.textDim,
    fontWeight: '700',
    textAlign: 'center',
  },
})
