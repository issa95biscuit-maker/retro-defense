import { useEffect, useState } from 'react'
import { Animated, StyleSheet, Text, View } from 'react-native'
import { getSettings } from '@/src/settings'
import { colors, fonts, sizes, space, themeColor } from '@/src/theme'

export interface BannerData {
  /** Change à chaque nouvelle bannière : relance l'animation. */
  id: number
  title: string
  /** Jeton et variation, ex. « JUP −3,69 % ». */
  token?: string
  /** true = baisse (rouge), false = hausse (vert), null/undefined = neutre. */
  down?: boolean | null
  boss?: boolean
}

/** Bannière d'intro de vague : glisse depuis le haut, tient, puis s'efface (animation native, sans re-rendu par frame). */
export function WaveBanner({ banner }: { banner: BannerData | null }) {
  const [anim] = useState(() => new Animated.Value(0))
  const id = banner?.id
  useEffect(() => {
    if (id === undefined) return
    anim.setValue(0)
    const hold = Math.max(sizes.game.bannerMs - 520, 400)
    const seq = Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(hold),
      Animated.timing(anim, { toValue: 2, duration: 260, useNativeDriver: true }),
    ])
    seq.start()
    return () => seq.stop()
  }, [id, anim])

  if (!banner) return null
  const cb = getSettings().colorblind
  const tone = banner.boss ? themeColor('boss', cb) : colors.warn
  const tokenColor = banner.down ? themeColor('down', cb) : banner.down === false ? themeColor('up', cb) : colors.textDim
  const opacity = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] })
  const translateY = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [-24, 0, -12] })
  const scale = anim.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0.8, 1.08, 1, 1] })
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Animated.View
        accessibilityRole="alert"
        accessibilityLabel={banner.title + (banner.token ? ', ' + banner.token : '')}
        style={[styles.box, { borderColor: tone, opacity, transform: [{ translateY }, { scale }] }]}
      >
        <Text style={[styles.title, { color: tone }]}>{banner.title}</Text>
        {banner.token ? <Text style={[styles.token, { color: tokenColor }]}>{banner.token}</Text> : null}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: space.lg, left: 0, right: 0, alignItems: 'center' },
  box: {
    backgroundColor: colors.overlay,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    alignItems: 'center',
    gap: space.xs,
  },
  title: { fontFamily: fonts.pixel, fontSize: sizes.pixel.lg, letterSpacing: 1 },
  token: { fontFamily: fonts.pixel, fontSize: sizes.pixel.md },
})
