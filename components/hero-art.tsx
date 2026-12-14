import { Canvas, Picture, createPicture, type SkPicture } from '@shopify/react-native-skia'
import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { drawShape, fillShape, getPaints, getShapes, setPaint } from '@/src/render/skiaKit'
import { sizes } from '@/src/theme'

/** Scène d'accueil : robots à gauche, aliens à droite, un laser entre les deux (vraies formes du jeu). */
function scene(width: number, height: number): SkPicture {
  return createPicture(
    (c) => {
      const sh = getShapes()
      const p = getPaints()
      const cell = Math.min(height / 2.2, width / 9)
      const stroke = sizes.game.strokeWidth
      const y1 = height * 0.3
      const y2 = height * 0.72
      const lx = cell * 1.0
      // sol des couloirs
      fillShape(c, sh.unitRect, 0, y1 - cell * 0.5, width, cell, 'lane', 0.9)
      fillShape(c, sh.unitRect, 0, y2 - cell * 0.5, width, cell, 'laneAlt', 0.9)
      // rangée 1 : générateur, laser, tir, rapide, tank
      drawShape(c, sh.generator, lx, y1, cell * 0.9, 'generator', stroke, sizes.game.fillAlpha)
      fillShape(c, sh.generatorCore, lx, y1, cell * 0.9, cell * 0.9, 'generator', 1)
      drawShape(c, sh.laser, lx + cell * 1.3, y1, cell * 0.9, 'laser', stroke, sizes.game.fillAlpha)
      fillShape(c, sh.laserEye, lx + cell * 1.3, y1, cell * 0.9, cell * 0.9, 'laser', 1)
      const bx0 = lx + cell * 1.3 + cell * 0.4
      const bx1 = width - cell * 2.9
      p.line.setStrokeWidth(sizes.game.beamGlowWidth)
      setPaint(p.line, 'laserBeam', sizes.game.beamGlowAlpha)
      c.drawLine(bx0, y1 - cell * 0.02, bx1, y1 - cell * 0.02, p.line)
      p.line.setStrokeWidth(sizes.game.beamWidth)
      setPaint(p.line, 'laserBeam', 1)
      c.drawLine(bx0, y1 - cell * 0.02, bx1, y1 - cell * 0.02, p.line)
      drawShape(c, sh.fast, width - cell * 2.2, y1, cell * 0.9, 'fast', stroke, sizes.game.fillAlpha)
      fillShape(c, sh.fastEyes, width - cell * 2.2, y1, cell * 0.9, cell * 0.9, 'alienEye', 1)
      drawShape(c, sh.tank, width - cell * 1.0, y1, cell * 0.9, 'tank', stroke * 1.6, sizes.game.fillAlpha)
      fillShape(c, sh.tankEyes, width - cell * 1.0, y1, cell * 0.9, cell * 0.9, 'alienEye', 0.9)
      // rangée 2 : bouclier, volant, boss
      drawShape(c, sh.shield, lx + cell * 0.6, y2, cell * 0.9, 'shield', stroke, sizes.game.fillAlpha)
      drawShape(c, sh.shieldMarks, lx + cell * 0.6, y2, cell * 0.9, 'shield', stroke * 0.75, 0)
      drawShape(c, sh.flyer, width - cell * 3.4, y2 - cell * 0.15, cell * 0.9, 'flyer', stroke, sizes.game.fillAlpha)
      fillShape(c, sh.flyerEye, width - cell * 3.4, y2 - cell * 0.15, cell * 0.9, cell * 0.9, 'alienEye', 1)
      drawShape(c, sh.boss, width - cell * 1.4, y2, cell * 1.6, 'boss', stroke * 1.5, sizes.game.fillAlpha)
      fillShape(c, sh.bossLights, width - cell * 1.4, y2, cell * 1.6, cell * 1.6, 'boss', 0.9)
    },
    { width, height },
  )
}

export function HeroArt({ height = 96 }: { height?: number }) {
  const [w, setW] = useState(0)
  const pic = useMemo(() => (w > 0 ? scene(w, height) : null), [w, height])
  useEffect(() => () => pic?.dispose(), [pic])
  function onLayout(e: LayoutChangeEvent) {
    setW(Math.floor(e.nativeEvent.layout.width))
  }
  return (
    <View
      style={[styles.wrap, { height }]}
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Illustration : des robots défendent la base contre des aliens"
    >
      <Canvas style={StyleSheet.absoluteFill}>{pic ? <Picture picture={pic} /> : null}</Canvas>
    </View>
  )
}

const styles = StyleSheet.create({ wrap: { borderRadius: sizes.radius, overflow: 'hidden' } })
