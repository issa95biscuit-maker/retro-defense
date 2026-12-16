/**
 * Présentation d'une SkPicture par image, sans passer par React.
 *
 * La boucle de jeu enregistre une image par frame ; au lieu d'un setState (re-rendu React 60 fois/s),
 * on donne directement l'image à la vue native Skia (`SkiaViewApi.setJsiProperty(id, 'picture', p)`,
 * le même appel que `SkiaPictureView` fait dans `componentDidUpdate`), qui se redessine seule.
 * Le côté natif garde sa propre référence (sk_sp) sur l'image : libérer l'objet JS ne l'efface pas.
 * Module pur (aucun import natif) pour être testé sous Node.
 */

/** Ce qu'il faut d'une SkPicture ici : pouvoir la libérer. */
export type Disposable = { dispose: () => void }

/** Sous-ensemble de `global.SkiaViewApi` utilisé. */
export type PictureViewApi = { setJsiProperty: (nativeId: number, name: string, value: unknown) => void }

/** Nombre d'images gardées côté JS (celle affichée + marge), les plus anciennes sont libérées. */
export const KEEP_PICTURES = 3

export type PicturePresenter<P extends Disposable> = {
  /** Affiche `p` dans la vue `nativeId`. Renvoie false si l'API native est absente (rien n'est fait). */
  present: (nativeId: number, p: P) => boolean
  /** Libère les images encore gardées (démontage). */
  clear: () => void
  /** Nombre d'images gardées (tests). */
  size: () => number
}

export function createPicturePresenter<P extends Disposable>(
  getApi: () => PictureViewApi | null | undefined,
  keep: number = KEEP_PICTURES,
): PicturePresenter<P> {
  const queue: P[] = []
  return {
    present(nativeId, p) {
      const api = getApi()
      if (!api) return false
      api.setJsiProperty(nativeId, 'picture', p)
      queue.push(p)
      while (queue.length > keep) queue.shift()?.dispose()
      return true
    },
    clear() {
      while (queue.length) queue.shift()?.dispose()
    },
    size: () => queue.length,
  }
}
