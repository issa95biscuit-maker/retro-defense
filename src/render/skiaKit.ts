import {
  BlurStyle,
  PaintStyle,
  Skia,
  StrokeCap,
  TileMode,
  matchFont,
  type SkColor,
  type SkFont,
  type SkPaint,
  type SkPath,
  type SkShader,
} from '@shopify/react-native-skia'
import { getSettings } from '@/src/settings'
import { sizes, themeColor, type ColorKey } from '@/src/theme'

/**
 * Objets Skia créés UNE seule fois (peintures, couleurs, formes unitaires) pour ne rien allouer
 * dans la boucle de rendu. Les formes sont définies dans une case de taille 1 centrée sur (0, 0)
 * et dessinées avec canvas.translate + canvas.scale.
 */
export type { ColorKey }

let colorCache: Partial<Record<ColorKey, SkColor>> = {}
let colorblindCached = false
export function col(k: ColorKey): SkColor {
  const cb = getSettings().colorblind
  if (cb !== colorblindCached) {
    colorblindCached = cb
    colorCache = {}
  }
  let c = colorCache[k]
  if (!c) {
    c = Skia.Color(themeColor(k, cb))
    colorCache[k] = c
  }
  return c
}

export interface Paints {
  fill: SkPaint
  stroke: SkPaint
  line: SkPaint
  /** Trait flouté (halo néon des lasers, qualité Haute). */
  glow: SkPaint
}
let paints: Paints | null = null
export function getPaints(): Paints {
  if (paints) return paints
  const fill = Skia.Paint()
  fill.setAntiAlias(true)
  fill.setStyle(PaintStyle.Fill)
  const stroke = Skia.Paint()
  stroke.setAntiAlias(true)
  stroke.setStyle(PaintStyle.Stroke)
  stroke.setStrokeCap(StrokeCap.Round)
  const line = Skia.Paint()
  line.setAntiAlias(true)
  line.setStyle(PaintStyle.Stroke)
  line.setStrokeCap(StrokeCap.Round)
  const glow = Skia.Paint()
  glow.setAntiAlias(true)
  glow.setStyle(PaintStyle.Stroke)
  glow.setStrokeCap(StrokeCap.Round)
  glow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, sizes.game.view.glowSigma, true))
  paints = { fill, stroke, line, glow }
  return paints
}

export function setPaint(p: SkPaint, k: ColorKey, alpha = 1): SkPaint {
  p.setColor(col(k))
  p.setAlphaf(alpha)
  return p
}

const R = (x: number, y: number, w: number, h: number) => Skia.XYWHRect(x, y, w, h)
const RR = (x: number, y: number, w: number, h: number, r: number) => Skia.RRectXY(R(x, y, w, h), r, r)

export interface Shapes {
  unitRect: SkPath // [0,1] x [0,1] (barres de vie, couloirs)
  generator: SkPath
  generatorCore: SkPath
  laser: SkPath
  laserEye: SkPath
  laserReticle: SkPath
  laserImpactStar: SkPath
  shield: SkPath
  shieldMarks: SkPath
  shieldCracks1: SkPath
  shieldCracks2: SkPath
  fast: SkPath
  fastEyes: SkPath
  fastChevron: SkPath
  tank: SkPath
  tankEyes: SkPath
  tankArmor: SkPath
  tankCracks: SkPath
  flyer: SkPath
  flyerEye: SkPath
  boss: SkPath
  bossLights: SkPath
  drone: SkPath // cockpit
  droneEyes: SkPath
  ring: SkPath // explosion (cercle de rayon 1)
  crosshair: SkPath
}

let shapes: Shapes | null = null
export function getShapes(): Shapes {
  if (shapes) return shapes
  const B = () => Skia.PathBuilder.Make()

  const hex = B()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    const x = Math.cos(a) * 0.34
    const y = Math.sin(a) * 0.3
    if (i === 0) hex.moveTo(x, y)
    else hex.lineTo(x, y)
  }
  hex.close()
  // mandibules
  hex.moveTo(-0.34, 0.12).lineTo(-0.44, 0.2).moveTo(-0.34, -0.12).lineTo(-0.44, -0.2)

  const cross = B()
  cross.addCircle(0, 0, 0.6)
  cross.moveTo(-1, 0).lineTo(-0.3, 0).moveTo(0.3, 0).lineTo(1, 0)
  cross.moveTo(0, -1).lineTo(0, -0.3).moveTo(0, 0.3).lineTo(0, 1)

  shapes = {
    unitRect: B()
      .addRect(R(0, 0, 1, 1))
      .detach(),
    // Générateur : boîtier carré + antenne
    generator: B()
      .addRRect(RR(-0.3, -0.26, 0.6, 0.58, 0.1))
      .moveTo(0, -0.26)
      .lineTo(0, -0.4)
      .addCircle(0, -0.42, 0.04)
      .moveTo(-0.3, 0.2)
      .lineTo(-0.38, 0.32)
      .moveTo(0.3, 0.2)
      .lineTo(0.38, 0.32)
      .detach(),
    generatorCore: B().addCircle(0, 0.03, 0.13).detach(),
    // Laser : corps + canon vers la droite + chenilles
    laser: B()
      .addRRect(RR(-0.3, -0.24, 0.44, 0.44, 0.08))
      .addRect(R(0.14, -0.08, 0.26, 0.12))
      .addRRect(RR(-0.36, 0.22, 0.56, 0.12, 0.05))
      .detach(),
    laserEye: B().addCircle(-0.08, -0.04, 0.07).detach(),
    // Réticule de verrouillage laser (4 coins arcade autour de l'origine, rayon 1)
    laserReticle: B()
      .moveTo(-1, -0.55)
      .lineTo(-1, -1)
      .lineTo(-0.55, -1)
      .moveTo(0.55, -1)
      .lineTo(1, -1)
      .lineTo(1, -0.55)
      .moveTo(1, 0.55)
      .lineTo(1, 1)
      .lineTo(0.55, 1)
      .moveTo(-0.55, 1)
      .lineTo(-1, 1)
      .lineTo(-1, 0.55)
      .detach(),
    // Étoile d'impact laser (4 branches principales + 4 étincelles diagonales, rayon 1, lisible sans couleur)
    laserImpactStar: B()
      .moveTo(-1, 0)
      .lineTo(1, 0)
      .moveTo(0, -1)
      .lineTo(0, 1)
      .moveTo(-0.62, -0.62)
      .lineTo(0.62, 0.62)
      .moveTo(-0.62, 0.62)
      .lineTo(0.62, -0.62)
      .detach(),
    // Bouclier : grand panneau vertical
    shield: B()
      .addRRect(RR(-0.18, -0.4, 0.36, 0.8, 0.12))
      .detach(),
    shieldMarks: B()
      .moveTo(-0.09, -0.2)
      .lineTo(0, -0.27)
      .lineTo(0.09, -0.2)
      .moveTo(-0.09, -0.02)
      .lineTo(0, -0.09)
      .lineTo(0.09, -0.02)
      .moveTo(-0.09, 0.16)
      .lineTo(0, 0.09)
      .lineTo(0.09, 0.16)
      .detach(),
    // Fissures du bouclier : stade 1 (entamé) et stade 2 (critique)
    shieldCracks1: B()
      .moveTo(0.16, -0.26)
      .lineTo(0.04, -0.17)
      .lineTo(0.08, -0.09)
      .lineTo(-0.04, -0.02)
      .moveTo(-0.16, 0.14)
      .lineTo(-0.05, 0.2)
      .lineTo(0.03, 0.16)
      .detach(),
    shieldCracks2: B()
      .moveTo(-0.17, -0.3)
      .lineTo(-0.04, -0.19)
      .lineTo(-0.09, -0.06)
      .lineTo(0.05, 0.04)
      .lineTo(-0.02, 0.22)
      .lineTo(0.12, 0.34)
      .moveTo(0.05, 0.04)
      .lineTo(0.17, 0.09)
      .moveTo(-0.09, -0.06)
      .lineTo(-0.17, -0.01)
      .detach(),
    // Rapide : soucoupe
    fast: B()
      .addOval(R(-0.34, -0.06, 0.68, 0.2))
      .addCircle(0, -0.08, 0.13)
      .moveTo(-0.18, 0.12)
      .lineTo(-0.24, 0.24)
      .moveTo(0.18, 0.12)
      .lineTo(0.24, 0.24)
      .detach(),
    fastEyes: B().addCircle(-0.05, -0.1, 0.03).addCircle(0.05, -0.1, 0.03).detach(),
    // Chevrons de vitesse << derrière la soucoupe Rapide (lisible sans couleur)
    fastChevron: B()
      .moveTo(0.48, -0.14)
      .lineTo(0.38, 0)
      .lineTo(0.48, 0.14)
      .moveTo(0.62, -0.11)
      .lineTo(0.54, 0)
      .lineTo(0.62, 0.11)
      .detach(),
    // Tank : hexagone blindé + mandibules
    tank: hex.detach(),
    tankEyes: B().addCircle(-0.12, -0.06, 0.05).addCircle(0.06, -0.06, 0.05).addCircle(-0.03, 0.08, 0.04).detach(),
    // Plaques de blindage intactes et fissures d'usure du Tank
    tankArmor: B()
      .moveTo(-0.18, -0.18)
      .lineTo(0.14, -0.18)
      .lineTo(0.22, 0)
      .lineTo(0.14, 0.18)
      .lineTo(-0.18, 0.18)
      .moveTo(0.14, -0.18)
      .lineTo(0.06, 0)
      .lineTo(0.14, 0.18)
      .detach(),
    tankCracks: B()
      .moveTo(-0.24, -0.14)
      .lineTo(-0.06, -0.02)
      .lineTo(-0.12, 0.12)
      .lineTo(0.04, 0.22)
      .moveTo(0.22, -0.12)
      .lineTo(0.08, 0.02)
      .lineTo(0.18, 0.15)
      .detach(),
    // Volant : ailes en delta
    flyer: B()
      .moveTo(-0.32, 0)
      .lineTo(0.3, -0.26)
      .lineTo(0.12, 0)
      .lineTo(0.3, 0.26)
      .close()
      .addCircle(-0.08, 0, 0.1)
      .detach(),
    flyerEye: B().addCircle(-0.12, -0.02, 0.035).detach(),
    // Rug Mothership : grand vaisseau
    boss: B()
      .addOval(R(-0.48, -0.12, 0.96, 0.3))
      .addOval(R(-0.22, -0.3, 0.44, 0.3))
      .moveTo(-0.3, 0.16)
      .lineTo(-0.38, 0.32)
      .moveTo(0, 0.18)
      .lineTo(0, 0.34)
      .moveTo(0.3, 0.16)
      .lineTo(0.38, 0.32)
      .detach(),
    bossLights: B()
      .addCircle(-0.34, 0.03, 0.035)
      .addCircle(-0.17, 0.05, 0.035)
      .addCircle(0, 0.06, 0.035)
      .addCircle(0.17, 0.05, 0.035)
      .addCircle(0.34, 0.03, 0.035)
      .detach(),
    // Drone du cockpit : vu de face (rayon ~0.5)
    drone: B()
      .addCircle(0, 0, 0.3)
      .moveTo(-0.3, 0)
      .lineTo(-0.5, -0.18)
      .lineTo(-0.5, 0.18)
      .close()
      .moveTo(0.3, 0)
      .lineTo(0.5, -0.18)
      .lineTo(0.5, 0.18)
      .close()
      .detach(),
    droneEyes: B().addCircle(-0.1, -0.05, 0.06).addCircle(0.1, -0.05, 0.06).detach(),
    ring: B().addCircle(0, 0, 1).detach(),
    crosshair: cross.detach(),
  }
  return shapes
}

const fontCache = new Map<number, SkFont | null>()
/** Police système en gras, une instance par taille (null si indisponible : on n'affiche pas le texte). */
export function getFont(size: number): SkFont | null {
  const key = Math.round(size * 2) / 2
  const hit = fontCache.get(key)
  if (hit !== undefined) return hit
  let f: SkFont | null
  try {
    f = matchFont({ fontFamily: 'sans-serif', fontSize: key, fontWeight: 'bold' })
  } catch {
    f = null
  }
  fontCache.set(key, f)
  return f
}

const widthCache = new Map<string, number>()
/** Largeur d'un texte (mémorisée : les textes de jeu sont peu nombreux). */
export function textWidth(font: SkFont, size: number, text: string): number {
  const k = size + '|' + text
  let w = widthCache.get(k)
  if (w === undefined) {
    w = font.measureText(text).width
    if (widthCache.size > 400) widthCache.clear()
    widthCache.set(k, w)
  }
  return w
}

/** Dessine une forme unitaire : remplissage translucide + contour néon. */
export function drawShape(
  canvas: import('@shopify/react-native-skia').SkCanvas,
  path: SkPath,
  x: number,
  y: number,
  scale: number,
  color: ColorKey,
  strokePx: number,
  fillAlpha: number,
  squashY = 1,
): void {
  const p = getPaints()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scale, scale * squashY)
  if (fillAlpha > 0) {
    canvas.drawPath(path, setPaint(p.fill, color, fillAlpha))
  }
  p.stroke.setStrokeWidth(strokePx / scale)
  canvas.drawPath(path, setPaint(p.stroke, color, 1))
  canvas.restore()
}

/** Éclair blanc de dégâts : remplit la forme par-dessus (alpha 0..1). */
export function flashShape(
  canvas: import('@shopify/react-native-skia').SkCanvas,
  path: SkPath,
  x: number,
  y: number,
  scale: number,
  alpha: number,
  squashY = 1,
): void {
  const p = getPaints()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scale, scale * squashY)
  canvas.drawPath(path, setPaint(p.fill, 'hitFlash', alpha))
  canvas.restore()
}

/** Remplit une forme unitaire (sans contour). */
export function fillShape(
  canvas: import('@shopify/react-native-skia').SkCanvas,
  path: SkPath,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  color: ColorKey,
  alpha = 1,
): void {
  const p = getPaints()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scaleX, scaleY)
  canvas.drawPath(path, setPaint(p.fill, color, alpha))
  canvas.restore()
}

/** Pour les tests visuels ou un changement de thème à chaud. */
export function resetSkiaKit(): void {
  colorCache = {}
}

let lightShader: SkShader | null = null
/** Dégradé de la lumière principale (haut gauche -> bas droite) dans l'espace unité des formes. */
export function getLightShader(): SkShader {
  if (lightShader) return lightShader
  const a = sizes.game.view.lightAlpha
  lightShader = Skia.Shader.MakeLinearGradient(
    Skia.Point(-0.45, -0.45),
    Skia.Point(0.35, 0.35),
    [Skia.Color('rgba(255,255,255,' + a + ')'), Skia.Color('rgba(255,255,255,0)')],
    null,
    TileMode.Clamp,
  )
  return lightShader
}

/**
 * Volume néon : faces latérales extrudées à l'opposé de la lumière (haut gauche), face avant sombre teintée,
 * dégradé de lumière, contour néon (rim light) et reflet spéculaire. layers = 1 en qualité Basse.
 */
export function drawVolume(
  canvas: import('@shopify/react-native-skia').SkCanvas,
  path: SkPath,
  x: number,
  y: number,
  scale: number,
  color: ColorKey,
  strokePx: number,
  layers: number,
  hi: boolean,
  squashY = 1,
): void {
  if (!(scale > 0)) return
  const V = sizes.game.view
  const p = getPaints()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scale, scale * squashY)
  const ex = V.extrudeX / sizes.game.robotScale
  const ey = V.extrudeY / sizes.game.robotScale
  for (let i = layers; i >= 1; i--) {
    const f = i / layers
    canvas.translate(ex * f, ey * f)
    canvas.drawPath(path, setPaint(p.fill, color, 0.9))
    canvas.drawPath(path, setPaint(p.fill, 'sideShade', V.sideAlpha + 0.1 * f))
    canvas.translate(-ex * f, -ey * f)
  }
  canvas.drawPath(path, setPaint(p.fill, 'robotBody', 1))
  canvas.drawPath(path, setPaint(p.fill, color, sizes.game.fillAlpha))
  if (hi) {
    p.fill.setShader(getLightShader())
    p.fill.setAlphaf(1)
    canvas.drawPath(path, p.fill)
    p.fill.setShader(null)
  }
  p.stroke.setStrokeWidth(strokePx / scale)
  canvas.drawPath(path, setPaint(p.stroke, color, 1))
  if (hi) canvas.drawCircle(-0.16, -0.18, V.specularRadius, setPaint(p.fill, 'specular', V.specularAlpha))
  canvas.restore()
}
