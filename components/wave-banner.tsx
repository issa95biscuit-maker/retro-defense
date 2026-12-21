import { useEffect, useState } from 'react'
import { Animated, StyleSheet, Text, View } from 'react-native'
import type { WaveBannerMeta } from '@/src/game/view'
import { getSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

export interface BannerData extends WaveBannerMeta {
  /** Change à chaque nouvelle bannière : relance l'animation. */
  id: number
}

/**
 * Bandeau d'annonce de vague, style carte arcade : barre d'accent (couleur du type d'alien, daltonien-safe),
 * badge VAGUE X/Y ou ALERTE BOSS, pastille alien (forme + nom), étiquette marché et indice tactique.
 * Glisse + fondu + léger pop (animation native), ne capte jamais les taps. Affichage seul : aucun impact sur le score.
 */
export function WaveBanner({ banner }: { banner: BannerData | null }) {
  const [anim] = useState(() => new Animated.Value(0))
  const id = banner?.id
  useEffect(() => {
    if (id === undefined) return
    anim.setValue(0)
    const hold = Math.max(sizes.game.bannerMs - 560, 400)
    const seq = Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.delay(hold),
      Animated.timing(anim, { toValue: 2, duration: 280, useNativeDriver: true }),
    ])
    seq.start()
    return () => seq.stop()
  }, [id, anim])

  if (!banner) return null
  const { colorblind: cb, textSize } = getSettings()
  const tone = themeColor(banner.colorKey, cb)
  const marketColor = banner.down === true ? themeColor('down', cb) : banner.down === false ? themeColor('up', cb) : colors.textDim
  const opacity = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] })
  const translateY = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [-28, 0, -14] })
  const scale = anim.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0.86, 1.05, 1, 0.97] })
  const small = scaledFont(sizes.font.xs, textSize)
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Animated.View
        accessibilityRole="alert"
        accessibilityLabel={banner.badge + ', ' + banner.alienName + ', marché ' + banner.market + '. ' + banner.tip}
        style={[styles.card, { borderColor: tone, opacity, transform: [{ translateY }, { scale }] }]}
      >
        <View style={[styles.accent, { backgroundColor: tone }]} />
        <View style={styles.body}>
          <View style={styles.row}>
            <View style={[styles.badge, { backgroundColor: tone }]}>
              <Text style={styles.badgeText}>{banner.badge}</Text>
            </View>
            <View style={[styles.chip, { borderColor: tone }]}>
              <Text style={[styles.chipText, { color: tone, fontSize: small }]}>
                {banner.shape} {banner.alienName}
              </Text>
            </View>
            <View style={styles.chip}>
              <Text style={[styles.chipText, { color: marketColor, fontSize: small }]}>{banner.market}</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.tip, { fontSize: small }]}>
            {banner.tip}
          </Text>
        </View>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: space.md, left: 0, right: 0, alignItems: 'center' },
  card: {
    flexDirection: 'row',
    maxWidth: '92%',
    backgroundColor: colors.overlay,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    overflow: 'hidden',
  },
  accent: { width: space.xs + 2 },
  body: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  badge: { borderRadius: sizes.radius / 2, paddingHorizontal: space.sm, paddingVertical: space.xs },
  badgeText: { fontFamily: fonts.pixel, fontSize: sizes.pixel.md, color: colors.buttonText, letterSpacing: 1 },
  chip: {
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    backgroundColor: colors.panel,
  },
  chipText: { fontSize: sizes.font.xs, fontWeight: '700' },
  tip: { color: colors.text, fontSize: sizes.font.xs },
})
