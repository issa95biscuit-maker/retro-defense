import { Canvas, Group, Path } from '@shopify/react-native-skia'
import { memo } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import type { RobotType } from '@/src/game/types'
import { colors, sizes } from '@/src/theme'
import { getShapes } from './skiaKit'
import { ROBOT_ICON_LAYERS, iconScale } from './robotIcon'

const ICON_COLOR: Record<RobotType, string> = {
  generator: colors.generator,
  laser: colors.laser,
  shield: colors.shield,
}

/**
 * Pictogramme statique d'un robot (palette) : mêmes formes que sur la grille. Mémoïsé, il ne se
 * redessine pas quand le HUD change. Purement décoratif (le bouton porte déjà le libellé accessible).
 */
export const RobotIcon = memo(function RobotIcon({
  type,
  size,
  style,
}: {
  type: RobotType
  size: number
  style?: StyleProp<ViewStyle>
}) {
  const k = iconScale(size)
  if (k <= 0) return null
  const shapes = getShapes()
  const color = ICON_COLOR[type]
  const half = size / 2
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Canvas style={{ width: size, height: size }}>
        <Group transform={[{ translateX: half }, { translateY: half }, { scale: k }]}>
          {ROBOT_ICON_LAYERS[type].map((l, i) => (
            <Path
              key={i}
              path={shapes[l.shape]}
              color={color}
              opacity={l.opacity}
              style={l.style}
              strokeWidth={l.style === 'stroke' ? sizes.border / k : undefined}
            />
          ))}
        </Group>
      </Canvas>
    </View>
  )
})
