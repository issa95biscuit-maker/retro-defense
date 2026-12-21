import { useEffect, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native'
import { playSfx } from '@/src/audio/sound'
import { haptic } from '@/src/render/haptics'
import { colors, fonts, sizes } from '@/src/theme'

type Variant = 'primary' | 'ghost' | 'warn'

/** Bouton arcade : police pixel, « tranche » 3D qui s'enfonce à l'appui, retour haptique, pulsation optionnelle. */
export function NeonButton({
  title,
  onPress,
  disabled,
  small,
  variant = 'primary',
  style,
  pulse,
  accessibilityLabel,
}: {
  title: string
  onPress?: () => void
  disabled?: boolean
  small?: boolean
  variant?: Variant
  style?: StyleProp<ViewStyle>
  /** Attire l'œil (ex. Cockpit prêt) : léger battement de l'échelle. */
  pulse?: boolean
  accessibilityLabel?: string
}) {
  const [scale] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (!pulse || disabled) {
      scale.setValue(1)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.08, duration: 420, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 420, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse, disabled, scale])

  const bg = disabled
    ? colors.buttonDisabled
    : variant === 'ghost'
      ? colors.panel
      : variant === 'warn'
        ? colors.warn
        : colors.button
  const edge = disabled
    ? colors.panel
    : variant === 'ghost'
      ? colors.ghostEdge
      : variant === 'warn'
        ? colors.warnEdge
        : colors.buttonEdge
  const fg = disabled ? colors.textDim : variant === 'ghost' ? colors.text : colors.buttonText
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={() => {
          haptic.tap()
          playSfx('click')
          onPress?.()
        }}
        hitSlop={small ? sizes.game.smallButtonHitSlop : 4}
        style={({ pressed }) => [
          styles.btn,
          small && styles.small,
          {
            backgroundColor: bg,
            borderBottomColor: edge,
            borderBottomWidth: pressed ? 1 : sizes.edge,
            marginTop: pressed ? sizes.edge - 1 : 0,
            transform: [
              { perspective: sizes.ui3d.perspective },
              { rotateX: (pressed ? sizes.ui3d.pressTiltDeg : 0) + 'deg' },
            ],
          },
          variant === 'ghost' && styles.ghost,
          style,
        ]}
      >
        <Text style={[styles.text, small && styles.smallText, { color: fg }]} numberOfLines={1}>
          {title}
        </Text>
      </Pressable>
    </Animated.View>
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
  text: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, letterSpacing: 0.5 },
  smallText: { fontSize: sizes.pixel.xs },
})
