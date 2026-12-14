import type { SkCanvas } from '@shopify/react-native-skia'
import { GAME_CONFIG } from '@/src/game/config'
import { cooldownRemainingMs } from '@/src/game/engine'
import type { AlienType, GameState, RobotType } from '@/src/game/types'
import { laserTarget } from '@/src/game/view'
import { sizes } from '@/src/theme'
import {
  comboText,
  currentStreak,
  flashAlpha,
  particleAt,
  particles,
  popScale,
  popupProgress,
  popups,
  rings,
  shakeOffset,
  streak,
  sweepTracked,
  track,
} from './fx'
import { cellCenterX, laneCenterY, type GridLayout } from './layout'
import {
  drawShape,
  fillShape,
  flashShape,
  getFont,
  getPaints,
  getShapes,
  setPaint,
  textWidth,
  type ColorKey,
} from './skiaKit'

/**
 * Rendu impératif de la grille dans un SkCanvas (enregistré dans une SkPicture à chaque frame).
 * Aucune allocation par frame hors des appels Skia (formes, peintures, pools d'effets pré-créés).
 * Les effets (« game feel ») viennent de ./fx ; leurs réglages sont dans sizes.game.fx (theme.ts).
 */
const G = sizes.game
const F = G.fx
const TAU = Math.PI * 2

const ROBOT_COLOR: Record<RobotType, ColorKey> = { generator: 'generator', laser: 'laser', shield: 'shield' }
const ALIEN_COLOR: Record<AlienType, ColorKey> = { fast: 'fast', tank: 'tank', flyer: 'flyer', boss: 'boss' }
const ALIEN_ID_OFFSET = 1_000_000 // sépare les identifiants robots / aliens dans le suivi

export interface DrawGameOptions {
  /** Libellé affiché sur le boss (ex. « RUG BONK »). */
  bossLabel: string | null
  /** Robot choisi dans la palette : les cases libres s'illuminent (vert = posable, rouge = pas maintenant). */
  selected?: RobotType | null
}

let frameNo = 0
let occupancy = new Uint8Array(0)
const shake = { x: 0, y: 0 }
const pt = { x: 0, y: 0, alpha: 0 }

export function drawGame(canvas: SkCanvas, s: GameState, l: GridLayout, now: number, opts: DrawGameOptions): void {
  const p = getPaints()
  const sh = getShapes()
  const c = l.cell
  if (!(c > 0)) return
  frameNo++

  canvas.save()
  if (shakeOffset(now, shake)) canvas.translate(shake.x, shake.y)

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
  // ligne de défense (x = 0), pulse + halo
  const pulse = 0.6 + 0.4 * Math.sin(now / 300)
  p.line.setStrokeWidth(G.baseLineWidth * 3.5)
  setPaint(p.line, 'baseLine', pulse * 0.18)
  canvas.drawLine(l.ox, l.oy, l.ox, l.oy + l.lanes * c, p.line)
  p.line.setStrokeWidth(G.baseLineWidth)
  setPaint(p.line, 'baseLine', pulse)
  canvas.drawLine(l.ox, l.oy, l.ox, l.oy + l.lanes * c, p.line)

  if (opts.selected && s.status === 'playing') drawPlacementGhosts(canvas, s, l, now, opts.selected)

  const stroke = G.strokeWidth

  // robots
  for (const r of s.robots) {
    const tr = track(r.id, r.hp, now, frameNo)
    const color = ROBOT_COLOR[r.type]
    const pop = popScale(tr, now)
    const scale = c * G.robotScale * pop
    const bob = Math.sin((now / F.idleBobMs) * TAU + r.id) * F.idleBobCells * c
    const x = l.ox + (r.col + 0.5) * c
    const y = laneCenterY(l, r.lane) + bob
    const fl = flashAlpha(tr, now)
    // ombre au sol
    fillShape(canvas, sh.ring, x, laneCenterY(l, r.lane) + c * 0.34, c * 0.3 * pop, c * 0.07 * pop, 'hpBack', 0.5)
    if (r.type === 'generator') {
      drawShape(canvas, sh.generator, x, y, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.generatorCore, x, y, scale, scale, color, 0.55 + 0.45 * Math.sin(now / 250 + r.id))
      if (fl > 0) flashShape(canvas, sh.generator, x, y, scale, fl * 0.8)
    } else if (r.type === 'laser') {
      const firing = laserTarget(s, r) !== null
      // recul + éclair de bouche : une salve toutes les recoilMs tant qu'une cible est dans le couloir
      let kick = 0
      let muzzle = 0
      if (firing) {
        const phase = ((now + r.id * 37) % F.recoilMs) / F.recoilMs
        kick = (1 - phase) * F.recoilCells * c
        muzzle = phase < 0.45 ? 1 - phase / 0.45 : 0
      }
      const rx = x - kick
      drawShape(canvas, sh.laser, rx, y, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.laserEye, rx, y, scale, scale, color, 1)
      if (muzzle > 0) {
        const mr = c * F.muzzleRadius * (0.6 + 0.8 * muzzle)
        canvas.drawCircle(rx + 0.42 * scale, y - 0.02 * scale, mr, setPaint(p.fill, 'laserBeam', muzzle))
        canvas.drawCircle(rx + 0.42 * scale, y - 0.02 * scale, mr * 0.5, setPaint(p.fill, 'hitFlash', muzzle))
      }
      if (fl > 0) flashShape(canvas, sh.laser, rx, y, scale, fl * 0.8)
    } else {
      // bouclier : reflet qui balaye le panneau
      drawShape(canvas, sh.shield, x, y, scale, color, stroke, G.fillAlpha)
      drawShape(canvas, sh.shieldMarks, x, y, scale, color, stroke * 0.75, 0)
      const shine = (now / 1400 + r.id * 0.17) % 1
      p.line.setStrokeWidth(2)
      setPaint(p.line, 'hitFlash', 0.35 * Math.sin(shine * Math.PI))
      canvas.drawLine(
        x - 0.14 * scale,
        y + (0.36 - shine * 0.72) * scale,
        x + 0.14 * scale,
        y + (0.2 - shine * 0.72) * scale,
        p.line,
      )
      if (fl > 0) flashShape(canvas, sh.shield, x, y, scale, fl * 0.8)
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
    // étincelle d'impact sur la cible
    canvas.drawCircle(x1, y0, c * 0.07 * (0.7 + 0.6 * flicker), setPaint(p.fill, 'hitFlash', 0.85))
  }

  // aliens
  const font = opts.bossLabel ? getFont(G.bossFontSize) : null
  for (const a of s.aliens) {
    const tr = track(ALIEN_ID_OFFSET + a.id, a.hp, now, frameNo)
    const fl = flashAlpha(tr, now)
    const x = cellCenterX(l, a.x)
    const baseY = laneCenterY(l, a.lane)
    let y = baseY
    const color = ALIEN_COLOR[a.type]
    let scale = c * G.alienScale * popScale(tr, now)
    if (a.type === 'boss') {
      scale = c * G.bossScale * popScale(tr, now)
      const bob = Math.sin(now / 260 + a.id) * 0.04 * c
      const ar = c * (0.95 + 0.12 * Math.sin(now / 220))
      canvas.save()
      canvas.translate(x, y + bob)
      canvas.scale(ar, ar * 0.7)
      p.stroke.setStrokeWidth(3 / ar)
      canvas.drawPath(sh.ring, setPaint(p.stroke, 'boss', F.bossAuraAlpha * (0.6 + 0.4 * Math.sin(now / 160))))
      canvas.restore()
      drawShape(canvas, sh.boss, x, y + bob, scale, color, stroke * 1.5, G.fillAlpha)
      // feux chenillard
      fillShape(canvas, sh.bossLights, x, y + bob, scale, scale, color, 0.35 + 0.65 * Math.abs(Math.sin(now / 140)))
      if (fl > 0) flashShape(canvas, sh.boss, x, y + bob, scale, fl * 0.8)
      if (font && opts.bossLabel) {
        canvas.drawText(opts.bossLabel, x - scale * 0.3, y - scale * 0.36, setPaint(p.fill, 'boss', 1), font)
      }
      y += bob
    } else if (a.type === 'flyer') {
      const flap = 1 + F.flapAmount * Math.sin((now / 1000) * F.flapHz * TAU + a.id)
      const bob = Math.sin(now / 200 + a.id) * 0.04 * c
      // ombre au sol : montre qu'il vole au-dessus de la grille
      fillShape(canvas, sh.ring, x, baseY + c * 0.3, c * 0.22, c * 0.06, 'hpBack', 0.45)
      y -= G.flyerLift * c
      drawShape(canvas, sh.flyer, x, y + bob, scale, color, stroke, G.fillAlpha, flap)
      fillShape(canvas, sh.flyerEye, x, y + bob, scale, scale, 'alienEye', 1)
      if (fl > 0) flashShape(canvas, sh.flyer, x, y + bob, scale, fl * 0.8, flap)
      y += bob
    } else if (a.type === 'tank') {
      // démarche lourde : petit coup de pied au sol, ombre large, contour épais
      const stomp = Math.abs(Math.sin(now / 420 + a.id)) * 0.035 * c
      fillShape(canvas, sh.ring, x, baseY + c * 0.32, c * 0.36, c * 0.08, 'hpBack', 0.55)
      y -= stomp
      drawShape(canvas, sh.tank, x, y, scale, color, stroke * 1.6, G.fillAlpha * 1.3)
      fillShape(canvas, sh.tankEyes, x, y, scale, scale, 'alienEye', 0.9)
      if (fl > 0) flashShape(canvas, sh.tank, x, y, scale, fl * 0.8)
    } else {
      // rapide : traînée de vitesse derrière lui et petit tangage
      const bob = Math.sin(now / 90 + a.id) * 0.04 * c
      p.line.setStrokeWidth(2)
      for (let i = 0; i < F.speedLines; i++) {
        const k = (now / 160 + i * 0.37 + a.id * 0.11) % 1
        const ly = y + (i - (F.speedLines - 1) / 2) * 0.11 * c
        setPaint(p.line, color, 0.5 * (1 - k))
        canvas.drawLine(x + (0.3 + k * 0.1) * c, ly, x + (0.45 + k * 0.4) * c, ly, p.line)
      }
      fillShape(canvas, sh.ring, x, baseY + c * 0.3, c * 0.2, c * 0.05, 'hpBack', 0.4)
      drawShape(canvas, sh.fast, x, y + bob, scale, color, stroke, G.fillAlpha)
      fillShape(canvas, sh.fastEyes, x, y + bob, scale, scale, 'alienEye', 1)
      if (fl > 0) flashShape(canvas, sh.fast, x, y + bob, scale, fl * 0.8)
      y += bob
    }
    const barY = a.type === 'boss' ? y - scale * 0.2 : y
    if (a.hp < a.maxHp) hpBar(canvas, x, barY, a.type === 'boss' ? c * 1.6 : c, a.hp / a.maxHp, 'hpAlien')
  }
  if ((frameNo & 31) === 0) sweepTracked(frameNo)

  // anneaux d'explosion
  for (const f of rings) {
    if (!f.active) continue
    const age = (now - f.start) / G.explosionDurationMs
    if (age >= 1 || age < 0) {
      f.active = false
      continue
    }
    const radius = c * G.explosionMaxRadius * (f.big ? 2 : 1) * (0.3 + 0.7 * age)
    canvas.save()
    canvas.translate(l.ox + f.x * c, l.oy + f.y * c)
    canvas.scale(radius, radius)
    p.stroke.setStrokeWidth((G.strokeWidth * 2) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, f.color, 1 - age))
    if (age < 0.35) canvas.drawPath(sh.ring, setPaint(p.fill, 'hitFlash', (0.35 - age) * 1.4))
    canvas.restore()
  }

  // particules
  for (const q of particles) {
    if (!particleAt(q, now, pt)) continue
    canvas.drawCircle(
      l.ox + pt.x * c,
      l.oy + pt.y * c,
      q.radius * (0.4 + 0.6 * pt.alpha),
      setPaint(p.fill, q.color, pt.alpha),
    )
  }

  // popups de score
  for (const q of popups) {
    const k = popupProgress(q, now)
    if (k < 0) continue
    const f = getFont(q.size)
    if (!f) continue
    const w = textWidth(f, q.size, q.text)
    const px = l.ox + q.x * c - w / 2
    const py = l.oy + (q.y - F.popupRise * k) * c
    const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
    canvas.drawText(q.text, px + 1, py + 1, setPaint(p.fill, 'hpBack', a), f)
    canvas.drawText(q.text, px, py, setPaint(p.fill, q.color, a), f)
  }
  canvas.restore()

  // bannière de combo (fixe : hors secousse), en haut au centre de la grille
  const n = currentStreak(now)
  if (n >= F.comboMinShow) {
    const f = getFont(F.comboBannerFont)
    if (f) {
      const age = now - streak.bannerAt
      const left = 1 - (now - streak.lastKillAt) / F.comboWindowMs
      const pop = age < F.comboPopMs ? 1 + 0.45 * (1 - age / F.comboPopMs) : 1
      const text = comboText(n)
      const w = textWidth(f, F.comboBannerFont, text)
      const cx = l.ox + (l.cols * c) / 2
      const cy = l.oy + c * 0.55
      canvas.save()
      canvas.translate(cx, cy)
      canvas.scale(pop, pop)
      const al = Math.min(Math.max(left * 2.2, 0), 1)
      canvas.drawText(text, -w / 2 + 2, 2, setPaint(p.fill, 'hpBack', al), f)
      canvas.drawText(text, -w / 2, 0, setPaint(p.fill, 'comboText', al), f)
      canvas.restore()
    }
  }
}

/** Cases libres : liseré pulsé (vert = on peut poser maintenant, rouge = énergie ou recharge insuffisante). */
function drawPlacementGhosts(canvas: SkCanvas, s: GameState, l: GridLayout, now: number, type: RobotType): void {
  const sh = getShapes()
  const c = l.cell
  const need = l.lanes * l.cols
  if (occupancy.length !== need) occupancy = new Uint8Array(need)
  else occupancy.fill(0)
  for (const r of s.robots) {
    const i = r.lane * l.cols + r.col
    if (i >= 0 && i < need) occupancy[i] = 1
  }
  const ok = s.energy >= GAME_CONFIG.robots[type].cost && cooldownRemainingMs(s, type) <= 0
  const color: ColorKey = ok ? 'ghost' : 'ghostBad'
  const a = F.ghostAlpha * (0.55 + 0.45 * Math.sin((now / F.ghostPulseMs) * TAU))
  const inset = c * 0.07
  for (let lane = 0; lane < l.lanes; lane++) {
    for (let col = 0; col < l.cols; col++) {
      if (occupancy[lane * l.cols + col]) continue
      fillShape(
        canvas,
        sh.unitRect,
        l.ox + col * c + inset,
        l.oy + lane * c + inset,
        c - 2 * inset,
        c - 2 * inset,
        color,
        a,
      )
    }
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
