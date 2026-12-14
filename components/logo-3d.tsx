import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { colors, fonts, sizes } from '@/src/theme'

/**
 * Logo « RETRO DEFENSE » extrudé en 3D : couches empilées (faces latérales sombres, à l'opposé de la lumière haut gauche)
 * puis face avant néon. Révélation : bascule de 75° vers la caméra + zoom (easeOutBack, 1 100 ms), puis léger
 * balancement en rotateY (qualité Haute). Tout tourne sur le thread UI (Reanimated) : 0 ms de JS par image.
 */
const L = sizes.logo3d

export function Logo3D({ hi, tiltX }: { hi: boolean; tiltX?: SharedValue<number> }) {
  const t = useSharedValue(0)
  const sway = useSharedValue(0)
  useEffect(() => {
    t.set(withTiming(1, { duration: L.revealMs, easing: Easing.out(Easing.back(1.4)) }))
    if (hi) {
      sway.set(
        withDelay(
          L.revealMs,
          withRepeat(
            withSequence(
              withTiming(1, { duration: L.swayMs, easing: Easing.inOut(Easing.sin) }),
              withTiming(-1, { duration: L.swayMs, easing: Easing.inOut(Easing.sin) }),
            ),
            -1,
            true,
          ),
        ),
      )
    }
  }, [hi, t, sway])

  const style = useAnimatedStyle(() => {
    const k = t.get()
    const tilt = tiltX ? tiltX.get() : 0
    return {
      opacity: interpolate(k, [0, 0.25], [0, 1], 'clamp'),
      transform: [
        { perspective: L.perspective },
        { rotateX: (1 - k) * 75 + 'deg' },
        { rotateY: sway.get() * L.swayDeg + tilt * L.tiltDeg + (1 - k) * -25 + 'deg' },
        { scale: 0.55 + 0.45 * k },
      ],
    }
  })

  const layers = hi ? L.layersHigh : L.layersLow
  return (
    <Animated.View style={style} accessible accessibilityRole="header" accessibilityLabel="RETRO Defense">
      <Extruded text="RETRO" size={sizes.pixel.logo} front={colors.magenta} side={colors.magentaDim} layers={layers} />
      <Extruded
        text="DEFENSE"
        size={sizes.pixel.xl + 4}
        front={colors.accent}
        side={colors.buttonEdge}
        layers={layers}
      />
    </Animated.View>
  )
}

function Extruded({
  text,
  size,
  front,
  side,
  layers,
}: {
  text: string
  size: number
  front: string
  side: string
  layers: number
}) {
  const depth = []
  for (let i = layers; i >= 1; i--) {
    depth.push(
      <Text
        key={i}
        style={[
          styles.t,
          styles.abs,
          {
            fontSize: size,
            lineHeight: size + 8,
            color: side,
            opacity: 0.45 + 0.55 * (1 - i / layers),
            left: i * L.stepPx,
            top: i * L.stepPx,
          },
        ]}
      >
        {text}
      </Text>,
    )
  }
  return (
    <View>
      {depth}
      <Text
        style={[
          styles.t,
          {
            fontSize: size,
            lineHeight: size + 8,
            color: front,
            textShadowColor: front,
            textShadowRadius: sizes.glowRadius,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  t: { fontFamily: fonts.pixel, letterSpacing: 2, textShadowOffset: { width: 0, height: 0 } },
  abs: { position: 'absolute' },
})
