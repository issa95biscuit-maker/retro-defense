import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native'
import { colors, fonts, sizes } from '@/src/theme'

/** Titre d'écran en police pixel avec halo néon (textShadow). */
export function PixelTitle({
  children,
  color = 'accent',
  size = 'xl',
  style,
}: {
  children: string
  color?: 'accent' | 'magenta' | 'warn' | 'danger' | 'gold' | 'text'
  size?: keyof typeof sizes.pixel
  style?: StyleProp<TextStyle>
}) {
  const c = colors[color]
  return (
    <Text
      accessibilityRole="header"
      style={[
        styles.t,
        { color: c, fontSize: sizes.pixel[size], textShadowColor: c, textShadowRadius: sizes.glowRadius },
        style,
      ]}
    >
      {children}
    </Text>
  )
}

/** Logo : RETRO en magenta, DEFENSE en cyan, ombre décalée façon arcade. */
export function Logo() {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="RETRO Defense">
      <Text style={[styles.logo, { color: colors.magenta, textShadowColor: colors.magentaDim }]}>RETRO</Text>
      <Text style={[styles.logo, styles.second, { color: colors.accent, textShadowColor: colors.buttonEdge }]}>
        DEFENSE
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  t: {
    fontFamily: fonts.pixel,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
  },
  logo: {
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.logo,
    lineHeight: sizes.pixel.logo + 8,
    letterSpacing: 2,
    textShadowOffset: { width: 3, height: 3 },
    textShadowRadius: 0,
  },
  second: { fontSize: sizes.pixel.xl + 4, lineHeight: sizes.pixel.xl + 8 },
})
