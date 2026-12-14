import type { SkCanvas } from '@shopify/react-native-skia'
import { sizes } from '@/src/theme'
import { makeSaucerBuffer, projectSaucer, RIM_RING, SAUCER_RINGS } from './saucer3d'
import { fillShape, getPaints, getShapes, setPaint } from './skiaKit'

/**
 * Soucoupe 3D (Rug Mothership) : coque pleine (ellipses ombrées) + fil de fer qui tourne, sommets projetés à chaque image
 * dans un tampon pré-alloué. Utilisée sur le plateau et dans le Cockpit.
 */
const S = sizes.game.saucer
const buf = makeSaucerBuffer(S.segments)
const TILT = (S.tiltDeg * Math.PI) / 180
const SIN_T = Math.sin(TILT)

export function drawSaucer(
  canvas: SkCanvas,
  x: number,
  y: number,
  scale: number,
  now: number,
  hi: boolean,
  flash = 0,
): void {
  if (!(scale > 0)) return
  const p = getPaints()
  const sh = getShapes()
  projectSaucer(buf, (now / 1000) * S.spinPerSec, TILT, S.focal)
  const n = buf.segments
  const o = buf.out

  // fil de fer arrière (derrière la coque)
  if (hi) wire(canvas, x, y, scale, true)

  // coque pleine : dessous sombre, bord néon, coque haute, dôme vitré
  fillShape(canvas, sh.ring, x, y + 0.12 * scale, 0.6 * scale, 0.6 * SIN_T * scale + 0.06 * scale, 'saucerHull', 1)
  fillShape(canvas, sh.ring, x, y, scale, SIN_T * scale + 0.08 * scale, 'boss', 0.55)
  fillShape(canvas, sh.ring, x, y, scale, SIN_T * scale + 0.08 * scale, 'sideShade', 0.35)
  fillShape(canvas, sh.ring, x, y - 0.1 * scale, 0.8 * scale, 0.8 * SIN_T * scale, 'boss', 0.45)
  fillShape(canvas, sh.ring, x, y - 0.3 * scale, 0.42 * scale, 0.3 * scale, 'saucerGlass', 0.3)
  if (hi) canvas.drawCircle(x - 0.14 * scale, y - 0.42 * scale, 0.06 * scale, setPaint(p.fill, 'specular', 0.7))

  // fil de fer avant
  wire(canvas, x, y, scale, false)

  // feux en chenillard sur le bord (face avant seulement)
  for (let i = 0; i < n; i += 2) {
    const v = (RIM_RING * n + i) * 3
    if (o[v + 2] > 0) continue
    const a = 0.35 + 0.65 * Math.max(Math.sin(now / 90 - i * 0.8), 0)
    canvas.drawCircle(x + o[v] * scale, y + o[v + 1] * scale, 0.045 * scale, setPaint(p.fill, 'warn', a))
  }
  if (flash > 0) fillShape(canvas, sh.ring, x, y, scale, SIN_T * scale + 0.1 * scale, 'hitFlash', flash * 0.7)
}

function wire(canvas: SkCanvas, x: number, y: number, scale: number, back: boolean): void {
  const p = getPaints()
  const n = buf.segments
  const o = buf.out
  p.line.setStrokeWidth(1.2)
  setPaint(p.line, 'boss', back ? S.backWireAlpha : S.wireAlpha)
  for (let r = 0; r < SAUCER_RINGS.length; r++) {
    for (let i = 0; i < n; i++) {
      const a = (r * n + i) * 3
      const b = (r * n + ((i + 1) % n)) * 3
      const isBack = o[a + 2] + o[b + 2] > 0
      if (isBack !== back) continue
      canvas.drawLine(x + o[a] * scale, y + o[a + 1] * scale, x + o[b] * scale, y + o[b + 1] * scale, p.line)
    }
  }
  // méridiens (un sur deux)
  for (let i = 0; i < n; i += 2) {
    for (let r = 0; r < SAUCER_RINGS.length - 1; r++) {
      const a = (r * n + i) * 3
      const b = ((r + 1) * n + i) * 3
      const isBack = o[a + 2] + o[b + 2] > 0
      if (isBack !== back) continue
      canvas.drawLine(x + o[a] * scale, y + o[a + 1] * scale, x + o[b] * scale, y + o[b + 1] * scale, p.line)
    }
  }
}
