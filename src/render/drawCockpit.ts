import type { SkCanvas } from '@shopify/react-native-skia'
import { alienSize, projectX, projectY, COCKPIT_CONFIG, type CockpitState } from '@/src/game/cockpit'
import { sizes } from '@/src/theme'
import { drawShape, fillShape, getPaints, getShapes, setPaint } from './skiaKit'

/**
 * Rendu 1re personne pseudo-3D du Cockpit : ciel étoilé, horizon néon, sol en grille perspective qui défile,
 * aliens qui grossissent quand z -> 0 (taille = base / (z + 0,2)), tableau de bord.
 */
const K = sizes.cockpit

// étoiles fixes (positions normalisées, générées une fois)
const stars: { x: number; y: number; tw: number }[] = []
{
  let s = 12345
  const r = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0
    return s / 4294967296
  }
  for (let i = 0; i < K.stars; i++) stars.push({ x: r(), y: r(), tw: r() * 6.28 })
}

export interface CockpitFx {
  /** Dernier tir (pixels) pour afficher le viseur. */
  shotX: number
  shotY: number
  shotAt: number
}

export function drawCockpit(
  canvas: SkCanvas,
  st: CockpitState,
  w: number,
  h: number,
  now: number,
  fx: CockpitFx,
): void {
  const p = getPaints()
  const sh = getShapes()
  const hy = COCKPIT_CONFIG.horizonY * h
  const cx = w / 2

  // ciel et sol
  fillShape(canvas, sh.unitRect, 0, 0, w, hy, 'cockpitSky')
  fillShape(canvas, sh.unitRect, 0, hy * 0.6, w, hy * 0.4, 'cockpitSkyLow', 0.8)
  fillShape(canvas, sh.unitRect, 0, hy, w, h - hy, 'cockpitGround')

  // étoiles
  for (const s of stars) {
    const a = 0.4 + 0.6 * Math.abs(Math.sin(now / 700 + s.tw))
    canvas.drawCircle(s.x * w, s.y * hy * 0.95, K.starRadius, setPaint(p.fill, 'cockpitStar', a))
  }

  // grille perspective : lignes qui convergent vers le point de fuite
  p.line.setStrokeWidth(K.gridLineWidth)
  setPaint(p.line, 'cockpitGrid', 0.45)
  const n = K.gridVerticalLines
  for (let i = 0; i <= n; i++) {
    const bx = ((i / n) * 3 - 1) * w // de -w à 2w au bas de l'écran
    canvas.drawLine(cx, hy, bx, h, p.line)
  }
  // lignes horizontales qui défilent vers le joueur
  const phase = ((now / 1000) * K.gridScrollPerSec) % 1
  const m = K.gridHorizontalLines
  for (let i = 0; i < m; i++) {
    const f = (i + phase) / m
    const y = hy + (h - hy) * f * f
    setPaint(p.line, 'cockpitGrid', 0.15 + 0.5 * f)
    canvas.drawLine(0, y, w, y, p.line)
  }
  // horizon
  p.line.setStrokeWidth(K.horizonLineWidth)
  setPaint(p.line, 'cockpitHorizon', 0.9)
  canvas.drawLine(0, hy, w, hy, p.line)

  // aliens : les plus lointains d'abord (z décroissant) sans trier (2 passes suffisent visuellement)
  for (let pass = 0; pass < 2; pass++) {
    for (const a of st.pool) {
      if (!a.active) continue
      if ((pass === 0) !== a.z > 0.5) continue
      const x = projectX(a) * w
      const y = projectY(a) * h
      const size = alienSize(a.z, a.kind) * h
      if (a.kind === 'mothership') {
        drawShape(canvas, sh.boss, x, y, size, 'boss', K.strokeWidth * 1.5, sizes.game.fillAlpha)
        fillShape(canvas, sh.bossLights, x, y, size, size, 'boss', 0.5 + 0.5 * Math.sin(now / 120))
        // PV restants (pastilles)
        for (let i = 0; i < a.hp; i++) {
          canvas.drawCircle(
            x - size * 0.3 + i * size * 0.12,
            y - size * 0.4,
            size * 0.03,
            setPaint(p.fill, 'danger', 1),
          )
        }
      } else {
        drawShape(canvas, sh.drone, x, y, size, 'fast', K.strokeWidth, sizes.game.fillAlpha)
        fillShape(canvas, sh.droneEyes, x, y, size, size, 'alienEye', 1)
      }
    }
  }

  // tableau de bord
  const dh = K.dashHeight * h
  fillShape(canvas, sh.unitRect, 0, h - dh, w, dh, 'cockpitDash', 0.95)
  p.line.setStrokeWidth(K.horizonLineWidth)
  setPaint(p.line, 'cockpitDashLine', 0.8)
  canvas.drawLine(0, h - dh, w * 0.3, h - dh * 0.6, p.line)
  canvas.drawLine(w * 0.3, h - dh * 0.6, w * 0.7, h - dh * 0.6, p.line)
  canvas.drawLine(w * 0.7, h - dh * 0.6, w, h - dh, p.line)

  // viseur au dernier tir
  const age = now - fx.shotAt
  if (age >= 0 && age < K.crosshairMs) {
    const s = K.crosshairSize * (1 + age / K.crosshairMs)
    canvas.save()
    canvas.translate(fx.shotX, fx.shotY)
    canvas.scale(s, s)
    p.stroke.setStrokeWidth(K.strokeWidth / s)
    canvas.drawPath(sh.crosshair, setPaint(p.stroke, 'crosshair', 1 - age / K.crosshairMs))
    canvas.restore()
  }
}
