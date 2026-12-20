import { Canvas, Picture, SkiaPictureView, type SkPicture } from '@shopify/react-native-skia'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

import { createPicturePresenter, type PictureViewApi } from './picturePresenter'

export type PictureSink = (p: SkPicture) => void

const nativeApi = (): PictureViewApi | undefined => (globalThis as { SkiaViewApi?: PictureViewApi }).SkiaViewApi

/**
 * Vue Skia qui affiche la dernière SkPicture reçue. La boucle de jeu enregistre une image par frame
 * (dessin impératif) et la pousse via sinkRef. Chemin normal : l'image va directement à la vue native
 * (`SkiaPictureView` + `SkiaViewApi.setJsiProperty`), sans setState ni re-rendu React à chaque frame.
 * Repli (API native absente) : l'ancien chemin Canvas + setState. Les anciennes images sont libérées.
 */
export function PictureCanvas({
  sinkRef,
  style,
}: {
  sinkRef: RefObject<PictureSink | null>
  style?: StyleProp<ViewStyle>
}) {
  // choisi une fois au montage : l'API native ne change pas en cours de route
  const [direct] = useState(() => !!nativeApi())
  return direct ? (
    <DirectPictureView sinkRef={sinkRef} style={style} />
  ) : (
    <StatePictureCanvas sinkRef={sinkRef} style={style} />
  )
}

function DirectPictureView({
  sinkRef,
  style,
}: {
  sinkRef: RefObject<PictureSink | null>
  style?: StyleProp<ViewStyle>
}) {
  const view = useRef<SkiaPictureView>(null)

  useEffect(() => {
    const presenter = createPicturePresenter<SkPicture>(nativeApi)
    sinkRef.current = (p) => {
      const v = view.current as (SkiaPictureView & { setPicture?: (pic: SkPicture) => void }) | null
      if (!v) {
        p.dispose()
        return
      }
      // Android : nativeId + SkiaViewApi. Web : la vue expose setPicture, pas nativeId.
      if (typeof v.nativeId === 'number' && presenter.present(v.nativeId, p)) return
      if (typeof v.setPicture === 'function') {
        v.setPicture(p)
        return
      }
      p.dispose()
    }
    return () => {
      sinkRef.current = null
      presenter.clear()
    }
  }, [sinkRef])

  return <SkiaPictureView ref={view} style={style} />
}

function StatePictureCanvas({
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
