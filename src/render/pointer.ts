/** Coordonnées d'un appui dans la vue cible. Android fournit locationX/Y ; le web peut n'avoir que offsetX/Y. */
export function pointerXY(nativeEvent: {
  locationX?: number
  locationY?: number
  offsetX?: number
  offsetY?: number
}): { x: number; y: number } | null {
  const x = Number.isFinite(nativeEvent.locationX) ? nativeEvent.locationX! : nativeEvent.offsetX
  const y = Number.isFinite(nativeEvent.locationY) ? nativeEvent.locationY! : nativeEvent.offsetY
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x: x as number, y: y as number }
}
