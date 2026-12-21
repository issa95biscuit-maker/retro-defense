/**
 * Remplace '@shopify/react-native-skia' pour le rendu hors appareil : même API Skia (JsiSkApi du portage web)
 * posée sur CanvasKit (WASM) tournant dans Node. Les fonctions de dessin du jeu (src/render/draw*.ts) sont utilisées telles quelles.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
const { JsiSkApi } = require('@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia')
const types = require('@shopify/react-native-skia/lib/commonjs/skia/types')
const CanvasKitInit = require('canvaskit-wasm/bin/canvaskit.js')
const { readFileSync } = require('fs')
const path = require('path')

let real: Any = null
let fontData: Uint8Array | null = null

export async function initSkia(fontFile: string): Promise<void> {
  const wasmDir = path.dirname((require as unknown as NodeRequire).resolve('canvaskit-wasm/bin/canvaskit.wasm'))
  const ck = await CanvasKitInit({ locateFile: (f: string) => path.join(wasmDir, f) })
  real = JsiSkApi(ck)
  fontData = new Uint8Array(readFileSync(fontFile))
}

export const Skia: Any = new Proxy(
  {},
  {
    get(_t, k) {
      if (!real) throw new Error('initSkia() non appelé')
      return real[k as string]
    },
  },
)
export const PaintStyle = types.PaintStyle
export const StrokeCap = types.StrokeCap
export const BlurStyle = types.BlurStyle
export const TileMode = types.TileMode

const fontCache = new Map<number, Any>()
export function matchFont(style: { fontSize?: number } = {}): Any {
  const size = style.fontSize ?? 14
  let f = fontCache.get(size)
  if (!f) {
    const data = real.Data.fromBytes(fontData as Uint8Array)
    const tf = real.Typeface.MakeFreeTypeFaceFromData(data)
    f = real.Font(tf, size)
    fontCache.set(size, f)
  }
  return f
}
