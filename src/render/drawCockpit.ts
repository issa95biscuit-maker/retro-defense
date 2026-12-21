import type { SkCanvas } from '@shopify/react-native-skia'
import { alienSize, projectX, projectY, COCKPIT_CONFIG, type CockpitState } from '@/src/game/cockpit'
import { getSettings } from '@/src/settings'
import { scaledFont, sizes } from '@/src/theme'
import {
  cockpitBeamAlpha,
  cockpitBossFlashAlpha,
  cockpitBreachVisual,
  cockpitBurstAt,
  cockpitCannonRecoil,
  cockpitThreatIntensity,
  type BreachVisual,
  type BurstVisual,
  type CockpitFx,
} from './cockpitFx'
import { drawSaucer } from './drawSaucer'
import { drawShape, fillShape, getFont, getPaints, getShapes, setPaint, textWidth } from './skiaKit'

export type { CockpitFx }

/**
 * Rendu 1re personne pseudo-3D du Cockpit : ciel étoilé, horizon néon, sol en grille perspective qui défile,
 * aliens qui grossissent quand z -> 0 (taille = base / (z + 0,2)) avec alerte de proximité avant brèche,
 * tableau de bord à canons jumeaux avec recul et éclairs de bouche, faisceaux laser, éclats d'impact
 * multi-anneaux (+30 / +150) et flash/secousse de brèche (-10 ⚡).
 */
const K = sizes.cockpit
const breachOut: BreachVisual = { alpha: 0, shakeX: 0, shakeY: 0 }
const burstOut: BurstVisual = { radius: 0, alpha: 0, flashAlpha: 0, popupY: 0 }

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
  const settings = getSettings()
  const lowQuality = settings.quality === 'low'
  const hy = COCKPIT_CONFIG.horizonY * h
  const cx = w / 2
  const dh = K.dashHeight * h
  const hasBreach = cockpitBreachVisual(fx, now, breachOut)
  let maxThreat = 0

  canvas.save()
  if (hasBreach) canvas.translate(breachOut.shakeX, breachOut.shakeY)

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
  const pulse = 0.5 + 0.5 * Math.sin(now / 85)
  for (let pass = 0; pass < 2; pass++) {
    for (const a of st.pool) {
      if (!a.active) continue
      if ((pass === 0) !== a.z > 0.5) continue
      const x = projectX(a) * w
      const y = projectY(a) * h
      const size = alienSize(a.z, a.kind) * h
      const threat = cockpitThreatIntensity(a.z)
      if (threat > maxThreat) maxThreat = threat

      if (a.kind === 'mothership') {
        drawSaucer(canvas, x, y, size * 0.55, now, true)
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

      // alerte de proximité (visuel seul, lisible sans couleur grâce aux coins de verrouillage)
      if (threat > 0) {
        const ringR = size * (0.56 + 0.06 * pulse)
        const alpha = (0.35 + 0.55 * threat) * (0.65 + 0.35 * pulse)
        canvas.save()
        canvas.translate(x, y)
        canvas.scale(ringR, ringR)
        p.stroke.setStrokeWidth((K.strokeWidth * 1.1) / ringR)
        canvas.drawPath(sh.ring, setPaint(p.stroke, 'danger', alpha * 0.75))
        canvas.restore()

        const half = size * (0.52 + 0.05 * pulse)
        const arm = Math.max(6, size * 0.18)
        p.line.setStrokeWidth(K.strokeWidth)
        setPaint(p.line, 'danger', alpha)
        // 4 coins de verrouillage [ ]
        canvas.drawLine(x - half, y - half, x - half + arm, y - half, p.line)
        canvas.drawLine(x - half, y - half, x - half, y - half + arm, p.line)
        canvas.drawLine(x + half, y - half, x + half - arm, y - half, p.line)
        canvas.drawLine(x + half, y - half, x + half, y - half + arm, p.line)
        canvas.drawLine(x - half, y + half, x - half + arm, y + half, p.line)
        canvas.drawLine(x - half, y + half, x - half, y + half - arm, p.line)
        canvas.drawLine(x + half, y + half, x + half - arm, y + half, p.line)
        canvas.drawLine(x + half, y + half, x + half, y + half - arm, p.line)
      }
    }
  }

  // faisceaux laser jumeaux depuis les canons du tableau de bord vers le point touché
  const beamAlpha = cockpitBeamAlpha(fx, now)
  const recoil = cockpitCannonRecoil(fx, now)
  const leftCannonX = w * 0.22
  const rightCannonX = w * 0.78
  const cannonY = h - dh * 0.78 + recoil
  if (beamAlpha > 0) {
    p.line.setStrokeWidth(K.beamWidth * 2.4)
    setPaint(p.line, 'laserBeam', beamAlpha * 0.3)
    canvas.drawLine(leftCannonX, cannonY, fx.shotX, fx.shotY, p.line)
    canvas.drawLine(rightCannonX, cannonY, fx.shotX, fx.shotY, p.line)
    p.line.setStrokeWidth(K.beamWidth)
    setPaint(p.line, 'hitFlash', beamAlpha * 0.9)
    canvas.drawLine(leftCannonX, cannonY, fx.shotX, fx.shotY, p.line)
    canvas.drawLine(rightCannonX, cannonY, fx.shotX, fx.shotY, p.line)
  }

  // éclats d'impact + rayons + double onde sur Boss + textes flottants (+30, +150, etc.)
  const popupSize = scaledFont(K.popupFont, settings.textSize)
  const font = getFont(popupSize)
  for (const b of fx.bursts) {
    if (!cockpitBurstAt(b, now, burstOut)) continue
    canvas.save()
    canvas.translate(b.x, b.y)
    canvas.scale(burstOut.radius, burstOut.radius)
    p.stroke.setStrokeWidth((K.strokeWidth * 1.4) / burstOut.radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, b.color, burstOut.alpha))
    canvas.restore()

    // rayons d'impact radiaux (réduits en qualité Basse)
    const rayCount = lowQuality
      ? Math.max(3, Math.floor((b.big ? K.bossImpactRays : K.impactRays) / 2))
      : b.big
        ? K.bossImpactRays
        : K.impactRays
    const rInner = burstOut.radius * 0.45
    const rOuter = burstOut.radius * (b.big ? 1.28 : 1.12)
    p.line.setStrokeWidth(b.big ? K.strokeWidth * 1.25 : K.strokeWidth * 0.9)
    setPaint(p.line, b.big ? 'gold' : b.color, burstOut.alpha * 0.85)
    for (let i = 0; i < rayCount; i++) {
      const ang = (Math.PI * 2 * i) / rayCount + (b.big ? 0.2 : 0.35)
      const cos = Math.cos(ang)
      const sin = Math.sin(ang)
      canvas.drawLine(b.x + cos * rInner, b.y + sin * rInner, b.x + cos * rOuter, b.y + sin * rOuter, p.line)
    }

    // seconde onde dorée + étoile d'impact à la destruction du Rug Mothership
    if (b.big) {
      const innerR = burstOut.radius * 0.62
      canvas.save()
      canvas.translate(b.x, b.y)
      canvas.scale(innerR, innerR)
      p.stroke.setStrokeWidth((K.strokeWidth * 1.2) / innerR)
      canvas.drawPath(sh.ring, setPaint(p.stroke, 'gold', burstOut.alpha * 0.8))
      canvas.restore()

      if (burstOut.flashAlpha > 0) {
        const starR = burstOut.radius * 0.72
        canvas.save()
        canvas.translate(b.x, b.y)
        canvas.rotate(((now - b.start) * 0.25) % 360, 0, 0)
        canvas.scale(starR, starR)
        p.stroke.setStrokeWidth((K.strokeWidth * 1.1) / starR)
        canvas.drawPath(sh.laserImpactStar, setPaint(p.stroke, 'hitFlash', burstOut.flashAlpha * 0.9))
        canvas.restore()
      }
    }

    if (burstOut.flashAlpha > 0) {
      canvas.drawCircle(b.x, b.y, burstOut.radius * 0.35, setPaint(p.fill, 'hitFlash', burstOut.flashAlpha * 0.75))
    }
    if (font && b.label) {
      const tw = textWidth(font, popupSize, b.label)
      canvas.drawText(b.label, b.x - tw / 2, burstOut.popupY, setPaint(p.fill, b.color, burstOut.alpha), font)
    }
  }

  // tableau de bord
  fillShape(canvas, sh.unitRect, 0, h - dh, w, dh, 'cockpitDash', 0.95)
  p.line.setStrokeWidth(K.horizonLineWidth)
  setPaint(p.line, maxThreat > 0.35 ? 'danger' : 'cockpitDashLine', maxThreat > 0.35 ? 0.65 + 0.35 * pulse : 0.8)
  canvas.drawLine(0, h - dh, w * 0.3, h - dh * 0.6, p.line)
  canvas.drawLine(w * 0.3, h - dh * 0.6, w * 0.7, h - dh * 0.6, p.line)
  canvas.drawLine(w * 0.7, h - dh * 0.6, w, h - dh, p.line)

  // canons jumeaux du tableau de bord (recul + éclair de bouche)
  const barrelBaseY = h + 2
  p.line.setStrokeWidth(Math.max(6, dh * 0.14))
  setPaint(p.line, 'cockpitDashLine', 0.95)
  canvas.drawLine(w * 0.18, barrelBaseY, leftCannonX, cannonY, p.line)
  canvas.drawLine(w * 0.82, barrelBaseY, rightCannonX, cannonY, p.line)
  p.line.setStrokeWidth(Math.max(2, dh * 0.05))
  setPaint(p.line, beamAlpha > 0 ? 'hitFlash' : 'laserBeam', beamAlpha > 0 ? 0.95 : 0.45)
  canvas.drawLine(w * 0.18, barrelBaseY, leftCannonX, cannonY, p.line)
  canvas.drawLine(w * 0.82, barrelBaseY, rightCannonX, cannonY, p.line)

  if (beamAlpha > 0) {
    const mr = K.cannonMuzzleRadius * (0.65 + 0.55 * beamAlpha)
    canvas.drawCircle(leftCannonX, cannonY, mr, setPaint(p.fill, 'laserBeam', beamAlpha * 0.45))
    canvas.drawCircle(rightCannonX, cannonY, mr, setPaint(p.fill, 'laserBeam', beamAlpha * 0.45))
    canvas.drawCircle(leftCannonX, cannonY, mr * 0.45, setPaint(p.fill, 'hitFlash', beamAlpha * 0.95))
    canvas.drawCircle(rightCannonX, cannonY, mr * 0.45, setPaint(p.fill, 'hitFlash', beamAlpha * 0.95))
  }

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

  canvas.restore()

  // flash doré amorti à la destruction du Rug Mothership en Cockpit
  const bossFlash = cockpitBossFlashAlpha(fx, now)
  if (bossFlash > 0) {
    fillShape(canvas, sh.unitRect, 0, 0, w, h, 'gold', bossFlash)
  }

  // flash de brèche sur le pare-brise (cadre danger + rappel -10 ⚡ au-dessus du tableau de bord)
  if (hasBreach) {
    const bw = K.breachBorderPx
    const edgeA = breachOut.alpha * 0.55
    fillShape(canvas, sh.unitRect, 0, 0, w, bw, 'danger', edgeA)
    fillShape(canvas, sh.unitRect, 0, h - bw, w, bw, 'danger', edgeA)
    fillShape(canvas, sh.unitRect, 0, bw, bw, h - bw * 2, 'danger', edgeA)
    fillShape(canvas, sh.unitRect, w - bw, bw, bw, h - bw * 2, 'danger', edgeA)
    fillShape(canvas, sh.unitRect, 0, 0, w, h, 'danger', breachOut.alpha * 0.14)
    if (font && fx.breachPenalty > 0) {
      const msg = '-' + fx.breachPenalty + ' ⚡'
      const tw = textWidth(font, popupSize, msg)
      canvas.drawText(msg, cx - tw / 2, h - dh - 12, setPaint(p.fill, 'danger', breachOut.alpha), font)
    }
  }
}
