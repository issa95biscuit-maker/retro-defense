import type { SkCanvas } from '@shopify/react-native-skia'
import type { AlienType, GameState, RobotType } from '@/src/game/types'
import { laserTarget } from '@/src/game/view'
import { sizes } from '@/src/theme'
import { cellCenterX, laneCenterY, type GridLayout } from './layout'
import { drawShape, fillShape, getFont, getPaints, getShapes, setPaint, type ColorKey } from './skiaKit'

/**
 * Rendu impératif de la grille dans un SkCanvas (enregistré dans une SkPicture à chaque frame).
 * Aucune allocation par frame hors des appels Skia (formes et peintures pré-créées).
 */
const G = sizes.game

const ROBOT_COLOR: Record<RobotType, ColorKey> = { generator: 'generator', laser: 'laser', shield: 'shield' }
const ALIEN_COLOR: Record<AlienType, ColorKey> = { fast: 'fast', tank: 'tank', flyer: 'flyer', boss: 'boss' }

// ------------------------------------------------------------------ explosions (pool fixe)

interface Fx {
  active: boolean
  x: number // en cases
  lane: number
  start: number
  color: ColorKey
  big: boolean
}
const fxPool: Fx[] = Array.from({ length: G.explosionPool }, () => ({
  active: false,
  x: 0,
  lane: 0,
  start: 0,
  color: 'explosion' as ColorKey,
  big: false,
}))

export function spawnFx(x: number, lane: number, now: number, color: ColorKey = 'explosion', big = false): void {
  let slot = fxPool[0]
  for (const f of fxPool) {
    if (!f.active) {
      slot = f
      break
    }
    if (f.start < slot.start) slot = f // recycle le plus ancien
  }
  slot.active = true
  slot.x = x
  slot.lane = lane
  slot.start = now
  slot.color = color
  slot.big = big
}

export function clearFx(): void {
  for (const f of fxPool) f.active = false
}

// ------------------------------------------------------------------ dessin

export interface DrawGameOptions {
  /** Libellé affiché sur le boss (ex. « RUG BONK »). */
  bossLabel: string | null
}

export function drawGame(canvas: SkCanvas, s: GameState, l: GridLayout, now: number, opts: DrawGameOptions): void {
  const p = getPaints()
  const sh = getShapes()
  const c = l.cell
  if (!(c > 0)) return

  // couloirs
  for (let lane = 0; lane < l.lanes; lane++) {
    fillShape(canvas, sh.unitRect, l.ox, l.oy + lane * c, l.cols * c, c, lane % 2 === 0 ? 'lane' : 'laneAlt')
  }
  // zone d'arrivée (à droite)
  fillShape(canvas, sh.unitRect, l.ox + l.cols * c, l.oy, l.width - (l.ox + l.cols * c), l.lanes * c, 'spawnZone', 0.6)

  // lignes de grille
  p.line.setStrokeWidth(G.gridLineWidth)
  setPaint(p.line, 'gridLine', 0.6)
  for (let col = 1; col < l.cols; col++) {
    const x = l.ox + col * c
    canvas.drawLine(x, l.oy, x, l.oy + l.lanes * c, p.line)
  }
  for (let lane = 1; lane < l.lanes; lane++) {
    const y = l.oy + lane * c
    canvas.drawLine(l.ox, y, l.ox + l.cols * c, y, p.line)
  }
  // ligne de défense (x = 0), pulse
  const pulse = 0.6 + 0.4 * Math.sin(now / 300)
  p.line.setStrokeWidth(G.baseLineWidth)
  setPaint(p.line, 'baseLine', pulse)
  canvas.drawLine(l.ox, l.oy, l.ox, l.oy + l.lanes * c, p.line)

  const stroke = G.strokeWidth

  // robots
  for (const r of s.robots) {
    const x = l.ox + (r.col + 0.5) * c
    const y = laneCenterY(l, r.lane)
    const color = ROBOT_COLOR[r.type]
    const scale = c * G.robotScale
    if (r.type === 'generator') {
      drawShape(canvas, sh.generator, x, y, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.generatorCore, x, y, scale, scale, color, 0.55 + 0.45 * Math.sin(now / 250 + r.id))
    } else if (r.type === 'laser') {
      drawShape(canvas, sh.laser, x, y, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.laserEye, x, y, scale, scale, color, 1)
    } else {
      drawShape(canvas, sh.shield, x, y, scale, color, stroke, G.fillAlpha)
      drawShape(canvas, sh.shieldMarks, x, y, scale, color, stroke * 0.75, 0)
    }
    if (r.hp < r.maxHp) hpBar(canvas, x, y, c, r.hp / r.maxHp, 'hpRobot')
  }

  // faisceaux laser (sous les aliens)
  const flicker = 0.75 + 0.25 * Math.sin(now / 40)
  for (const r of s.robots) {
    if (r.type !== 'laser') continue
    const t = laserTarget(s, r)
    if (!t) continue
    const x0 = l.ox + (r.col + 0.9) * c
    const y0 = laneCenterY(l, r.lane) - 0.02 * c
    const x1 = cellCenterX(l, t.x)
    p.line.setStrokeWidth(G.beamGlowWidth)
    setPaint(p.line, 'laserBeam', G.beamGlowAlpha * flicker)
    canvas.drawLine(x0, y0, x1, y0, p.line)
    p.line.setStrokeWidth(G.beamWidth)
    setPaint(p.line, 'laserBeam', flicker)
    canvas.drawLine(x0, y0, x1, y0, p.line)
  }

  // aliens
  const font = opts.bossLabel ? getFont(G.bossFontSize) : null
  for (const a of s.aliens) {
    const x = cellCenterX(l, a.x)
    let y = laneCenterY(l, a.lane)
    const color = ALIEN_COLOR[a.type]
    const bob = Math.sin(now / 200 + a.id) * 0.03 * c
    let scale = c * G.alienScale
    if (a.type === 'boss') {
      scale = c * G.bossScale
      drawShape(canvas, sh.boss, x, y + bob, scale, color, stroke * 1.5, G.fillAlpha)
      fillShape(canvas, sh.bossLights, x, y + bob, scale, scale, color, 0.5 + 0.5 * Math.sin(now / 120))
      if (font && opts.bossLabel) {
        canvas.drawText(opts.bossLabel, x - scale * 0.3, y - scale * 0.36, setPaint(p.fill, 'boss', 1), font)
      }
    } else if (a.type === 'flyer') {
      y -= G.flyerLift * c
      drawShape(canvas, sh.flyer, x, y + bob, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.flyerEye, x, y + bob, scale, scale, 'alienEye', 1)
    } else if (a.type === 'tank') {
      drawShape(canvas, sh.tank, x, y, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.tankEyes, x, y, scale, scale, 'alienEye', 0.9)
    } else {
      drawShape(canvas, sh.fast, x, y + bob, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.fastEyes, x, y + bob, scale, scale, 'alienEye', 1)
    }
    const barY = a.type === 'boss' ? y - scale * 0.2 : y
    if (a.hp < a.maxHp) hpBar(canvas, x, barY, a.type === 'boss' ? c * 1.6 : c, a.hp / a.maxHp, 'hpAlien')
  }

  // explosions
  for (const f of fxPool) {
    if (!f.active) continue
    const age = (now - f.start) / G.explosionDurationMs
    if (age >= 1 || age < 0) {
      f.active = false
      continue
    }
    const radius = c * G.explosionMaxRadius * (f.big ? 2 : 1) * (0.3 + 0.7 * age)
    canvas.save()
    canvas.translate(cellCenterX(l, f.x), laneCenterY(l, f.lane))
    canvas.scale(radius, radius)
    p.stroke.setStrokeWidth((G.strokeWidth * 1.5) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, f.color, 1 - age))
    canvas.restore()
  }
}

function hpBar(canvas: SkCanvas, x: number, y: number, c: number, ratio: number, color: ColorKey): void {
  const sh = getShapes()
  const w = c * G.hpBarWidth
  const left = x - w / 2
  const top = y - c * G.hpBarOffset
  fillShape(canvas, sh.unitRect, left, top, w, G.hpBarHeight, 'hpBack', 0.9)
  fillShape(canvas, sh.unitRect, left, top, w * Math.min(Math.max(ratio, 0), 1), G.hpBarHeight, color, 1)
}
