import { type ReactNode } from 'react'
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { colors, fonts, sizes, space } from '@/src/theme'

/** Cadre arcade : bordure épaisse, titre en police pixel. */
export function Panel({
  title,
  tone = 'accent',
  children,
  style,
}: {
  title?: string
  tone?: 'accent' | 'magenta' | 'warn' | 'danger' | 'gold'
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const color = colors[tone]
  return (
    <View style={[styles.panel, { borderColor: colors.panelBorder }, style]}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    padding: space.lg,
    gap: space.sm,
  },
  title: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, letterSpacing: 1, marginBottom: space.xs },
})
