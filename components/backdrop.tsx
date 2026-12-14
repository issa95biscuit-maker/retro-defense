import { Canvas, Picture, Skia, createPicture, type SkPicture } from '@shopify/react-native-skia'
import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { col, getPaints, setPaint } from '@/src/render/skiaKit'
import { sizes } from '@/src/theme'

/** Nombre d'étoiles du ciel d'accueil (dessin statique, enregistré une seule fois par taille d'écran). */
const STARS = 46

function build(width: number, height: number): SkPicture {
  return createPicture(
    (c) => {
      const p = getPaints()
      // étoiles pseudo-aléatoires (graine fixe : le même ciel à chaque lancement)
      let seed = 0x2f6e2b1
      const rnd = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (let i = 0; i < STARS; i++) {
        const x = Math.floor(rnd() * width)
        const y = Math.floor(rnd() * height)
        const big = rnd() > 0.82
        setPaint(p.fill, big ? 'magenta' : 'textDim', big ? 0.5 : 0.35)
        c.drawRect(Skia.XYWHRect(x, y, big ? 3 : 2, big ? 3 : 2), p.fill)
      }
      // lignes de balayage CRT, très discrètes
      p.line.setStrokeWidth(sizes.scanline.width)
      p.line.setColor(col('scanline'))
      for (let y = 0; y < height; y += sizes.scanline.gap) {
        c.drawLine(0, y + 0.5, width, y + 0.5, p.line)
      }
    },
    { width, height },
  )
}

/** Fond « arcade » des écrans hors jeu : ciel étoilé + scanlines. N'intercepte aucun appui. */
export function Backdrop() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const pic = useMemo(() => (size ? build(size.w, size.h) : null), [size])
  useEffect(() => () => pic?.dispose(), [pic])

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    if (width > 0 && height > 0)
      setSize((cur) => (cur && cur.w === width && cur.h === height ? cur : { w: width, h: height }))
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Canvas style={StyleSheet.absoluteFill}>{pic ? <Picture picture={pic} /> : null}</Canvas>
    </View>
  )
}
