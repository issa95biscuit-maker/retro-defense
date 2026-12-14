import { Canvas, Picture, type SkPicture } from '@shopify/react-native-skia'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

export type PictureSink = (p: SkPicture) => void

/**
 * Canvas Skia qui affiche la dernière SkPicture reçue. La boucle de jeu enregistre une image par frame
 * (dessin impératif, sans allocation d'éléments React) et la pousse via sinkRef : seul ce petit composant
 * est re-rendu à chaque frame, pas tout l'écran. Les anciennes images sont libérées.
 */
export function PictureCanvas({
  sinkRef,
  style,
}: {
  sinkRef: RefObject<PictureSink | null>
  style?: StyleProp<ViewStyle>
}) {
  const [pic, setPic] = useState<SkPicture | null>(null)
  const old = useRef<SkPicture[]>([])

  useEffect(() => {
    sinkRef.current = setPic
    return () => {
      sinkRef.current = null
    }
  }, [sinkRef])

  useEffect(() => {
    if (!pic) return
    const q = old.current
    q.push(pic)
    // garde les 3 dernières (celle affichée + marge), libère les plus anciennes
    while (q.length > 3) q.shift()?.dispose()
  }, [pic])

  return <Canvas style={style}>{pic ? <Picture picture={pic} /> : null}</Canvas>
}
