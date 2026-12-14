import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native'
import { colors, sizes } from '@/src/theme'

export function NeonButton({
  title,
  onPress,
  disabled,
  small,
  variant = 'primary',
  style,
}: {
  title: string
  onPress?: () => void
  disabled?: boolean
  small?: boolean
  variant?: 'primary' | 'ghost' | 'warn'
  style?: StyleProp<ViewStyle>
}) {
  const bg = disabled
    ? colors.buttonDisabled
    : variant === 'ghost'
      ? colors.panel
      : variant === 'warn'
        ? colors.warn
        : colors.button
  const fg = disabled ? colors.textDim : variant === 'ghost' ? colors.text : colors.buttonText
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.btn,
        small && styles.small,
        { backgroundColor: bg, opacity: pressed ? 0.75 : 1 },
        variant === 'ghost' && styles.ghost,
        style,
      ]}
    >
      <Text style={[styles.text, small && styles.smallText, { color: fg }]}>{title}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  btn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.radius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: sizes.pad,
  },
  small: {
    height: sizes.game.smallButtonHeight,
    minWidth: sizes.game.smallButtonMinWidth,
    paddingHorizontal: sizes.gap,
  },
  ghost: { borderWidth: 1, borderColor: colors.panelBorder },
  text: { fontSize: sizes.font.md, fontWeight: '700' },
  smallText: { fontSize: sizes.font.sm },
})
