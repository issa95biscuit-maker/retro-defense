import { Skia, TileMode, type SkCanvas, type SkMatrix, type SkPath, type SkShader } from '@shopify/react-native-skia'
import { GAME_CONFIG } from '@/src/game/config'
import { upcomingSpawnLanes } from '@/src/game/arrivals'
import { baseThreatLanes } from '@/src/game/threat'
import { cooldownRemainingMs } from '@/src/game/engine'
import type { Alien, AlienType, GameState, Robot, RobotType } from '@/src/game/types'
import { laserTarget } from '@/src/game/view'
import type { Quality } from '@/src/settings'
import { colors, sizes } from '@/src/theme'
import { cameraAt, crtProgress, type CameraPose } from './camera'
import { drawSaucer } from './drawSaucer'
import {
  bossBarFlash,
  bossBarPctText,
  bossHud,
  bossKill,
  bossKillBarAlpha,
  bossKillFlashAlpha,
  bossKillProgress,
  bossKillWaveProgress,
  bossSpawn,
  bossSpawnBorderAlpha,
  bossSpawnProgress,
  bossSpawnWaveProgress,
  cellDeny,
  cellDenyAlpha,
  cellPress,
  comboText,
  currentStreak,
  fastDashPulse,
  fastStretchX,
  flashAlpha,
  flyerHoverPulse,
  generatorCharge,
  tankArmorStage,
  tankStompImpact,
  generatorSurge,
  laserBeamPulseProgress,
  laserImpactPulse,
  laserOverheatPulse,
  laserTargetElevationOffset,
  shieldCriticalPulse,
  shieldWearStage,
  trackedHeat,
  updateLaserHeat,
  victoryBorderAlpha,
  victoryFlashAlpha,
  victoryFx,
  victoryProgress,
  victoryWaveProgress,
  waveClearProgress,
  waveClearSweepX,
  wavePulseProgress,
  wavePulseSweepX,
  particleAt,
  particles,
  popScale,
  popupProgress,
  popups,
  recycleHold,
  recycleHoldProgress,
  rings,
  shakeOffset,
  streak,
  sweepTracked,
  track,
  updateBossBar,
} from './fx'
import { projectPoint, type BoardView } from './projection'
import {
  drawVolume,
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
 * Rendu du plateau en 3D (caméra basse) dans un SkCanvas, enregistré dans une SkPicture à chaque image :
 * ciel + horizon néon (parallaxe), sol en perspective (matrice 3×3 précalculée), entités en volume triées
 * par profondeur (couloir du fond d'abord) avec brouillard, ombres de contact, débris 3D, caméra cinématique.
 * Aucune allocation par image : matrices, dégradés et chemins sont créés une fois par taille d'écran.
 * Règles visuelles : docs/DIRECTION_ARTISTIQUE.md ; réglages : sizes.game (theme.ts).
 */
const G = sizes.game
const F = G.fx
const V = G.view
const TAU = Math.PI * 2
const GEN_INTERVAL_TICKS = Math.max(1, Math.round(GAME_CONFIG.robots.generator.intervalSec * GAME_CONFIG.tickRate))

const ROBOT_COLOR: Record<RobotType, ColorKey> = { generator: 'generator', laser: 'laser', shield: 'shield' }
const ALIEN_COLOR: Record<AlienType, ColorKey> = { fast: 'fast', tank: 'tank', flyer: 'flyer', boss: 'boss' }
const ALIEN_ID_OFFSET = 1_000_000

export interface DrawGameOptions {
  /** Libellé affiché sur le boss (ex. « RUG BONK »). */
  bossLabel: string | null
  /** Robot choisi dans la palette : les cases libres s'illuminent (vert = posable, rouge = pas maintenant). */
  selected?: RobotType | null
  /** 'low' coupe brouillard, halos, horizon animé, reflets, et réduit les volumes à une couche. */
  quality?: Quality
}

// ------------------------------------------------------------------ ressources par taille d'écran
let cachedView: BoardView | null = null
let floorMatrix: SkMatrix | null = null
let skyShader: SkShader | null = null
let mountains: SkPath | null = null

function prepare(v: BoardView): void {
  if (v === cachedView) return
  cachedView = v
  floorMatrix = Skia.Matrix(v.m)
  skyShader = Skia.Shader.MakeLinearGradient(
    Skia.Point(0, 0),
    Skia.Point(0, Math.max(v.horizonY, 1)),
    [Skia.Color(colors.skyTop), Skia.Color(colors.skyMid), Skia.Color(colors.skyHorizon)],
    [0, 0.6, 1],
    TileMode.Clamp,
  )
  // montagnes en dents de scie (graine fixe)
  const b = Skia.PathBuilder.Make()
  const hy = v.horizonY
  b.moveTo(-20, hy)
  let seed = 7
  for (let x = -20; x <= v.width + 40; x += 34) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
    const peak = hy - (0.25 + (seed / 4294967296) * 0.55) * hy * 0.55
    b.lineTo(x + 17, peak)
    b.lineTo(x + 34, hy - hy * 0.06)
  }
  b.lineTo(v.width + 40, hy)
  b.close()
  mountains = b.detach()
}

// ------------------------------------------------------------------ état réutilisé (aucune allocation)
let frameNo = 0
let occupancy = new Uint8Array(0)
let arrivals = new Float32Array(0)
let threats = new Float32Array(0)
const shake = { x: 0, y: 0 }
const pose: CameraPose = { zoom: 1, fx: 0, fy: 0, rot: 0 }
const P = { x: 0, y: 0, s: 0 }
const Q = { x: 0, y: 0, s: 0 }
const pt = { x: 0, y: 0, h: 0, alpha: 0 }

export function drawGame(canvas: SkCanvas, s: GameState, v: BoardView, now: number, opts: DrawGameOptions): void {
  const c0 = v.frontCell
  if (!(c0 > 0)) return
  const hi = opts.quality !== 'low'
  const layers = hi ? V.layersHigh : V.layersLow
  prepare(v)
  frameNo++
  const p = getPaints()

  canvas.save()
  if (shakeOffset(now, shake)) canvas.translate(shake.x, shake.y)
  cameraAt(now, pose)
  if (pose.zoom !== 1 || pose.rot !== 0) {
    canvas.translate(pose.fx, pose.fy)
    canvas.scale(pose.zoom, pose.zoom)
    if (pose.rot !== 0) canvas.rotate(pose.rot, 0, 0)
    canvas.translate(-pose.fx, -pose.fy)
  }

  drawSky(canvas, v, now, hi)
  drawFloor(canvas, s, v, now, opts.selected ?? null)

  // entités : couloir du fond (0) vers l'avant, pour un tri en profondeur correct
  const boldFont = opts.bossLabel ? getFont(G.bossFontSize) : null
  for (let lane = 0; lane < v.lanes; lane++) {
    for (const r of s.robots) if (r.lane === lane) drawRobot(canvas, s, r, v, now, layers, hi)
    for (const r of s.robots) if (r.lane === lane && r.type === 'laser') drawBeam(canvas, s, r, v, now, hi)
    for (const a of s.aliens) if (a.lane === lane) drawAlien(canvas, a, v, now, layers, hi, opts.bossLabel, boldFont)
    drawLaserLocks(canvas, s, lane, v, now)
    if (hi && lane < v.lanes - 1) {
      // brouillard cumulé : les couloirs déjà dessinés (plus loin) s'estompent un peu plus à chaque rang
      projectPoint(v, 0, lane + 1, Q)
      fillShape(canvas, getShapes().unitRect, 0, v.horizonY, v.width, Q.y - v.horizonY, 'fog', V.fogAlpha)
    }
  }
  if ((frameNo & 31) === 0) sweepTracked(frameNo)

  drawFx(canvas, s, v, now, hi)
  canvas.restore()

  const bossFlash = bossKillFlashAlpha(now)
  if (bossFlash > 0) {
    fillShape(canvas, getShapes().unitRect, 0, 0, v.width, v.height, 'hitFlash', bossFlash)
  }
  const vicFlash = victoryFlashAlpha(now)
  if (vicFlash > 0) {
    fillShape(canvas, getShapes().unitRect, 0, 0, v.width, v.height, 'gold', vicFlash)
  }
  drawBossSpawnAlert(canvas, v, now)
  drawVictoryFrame(canvas, v, now)

  drawBossBar(canvas, s, v, now, opts.bossLabel)
  drawCombo(canvas, v, now)
  drawCrt(canvas, v, now)
  void p
}

// ------------------------------------------------------------------ décor
function drawSky(canvas: SkCanvas, v: BoardView, now: number, hi: boolean): void {
  const p = getPaints()
  const sh = getShapes()
  const hy = v.horizonY
  const w = v.width
  if (skyShader) {
    p.fill.setShader(skyShader)
    p.fill.setAlphaf(1)
    canvas.save()
    canvas.translate(0, 0)
    canvas.scale(w, hy)
    canvas.drawPath(sh.unitRect, p.fill)
    canvas.restore()
    p.fill.setShader(null)
  }
  // soleil synthwave rayé, à moitié sous l'horizon
  const R = v.height * V.sunRadiusFrac
  canvas.drawCircle(w / 2, hy, R, setPaint(p.fill, 'sun', 0.9))
  canvas.drawCircle(w / 2, hy - R * 0.25, R * 0.72, setPaint(p.fill, 'sunTop', 0.55))
  for (let i = 0; i < 4; i++) {
    const yy = hy - R * (0.12 + i * 0.2)
    fillShape(canvas, sh.unitRect, w / 2 - R, yy, R * 2, 1.5 + i * 0.8, 'skyHorizon', 1)
  }
  // montagnes (légère parallaxe)
  if (mountains) {
    const sway = hi ? Math.sin(now / 4000) * V.mountainSwayPx : 0
    canvas.save()
    canvas.translate(sway, 0)
    canvas.drawPath(mountains, setPaint(p.fill, 'mountain', 1))
    p.stroke.setStrokeWidth(1.2)
    canvas.drawPath(mountains, setPaint(p.stroke, 'mountainEdge', 0.55))
    canvas.restore()
  }
  // sol lointain + grille néon qui défile (parallaxe derrière le plateau)
  fillShape(canvas, sh.unitRect, 0, hy, w, v.height - hy, 'floor', 1)
  p.line.setStrokeWidth(1)
  const nv = V.horizonVLines
  setPaint(p.line, 'floorGrid', 0.35)
  for (let i = 0; i <= nv; i++) {
    const bx = ((i / nv) * 3 - 1) * w
    canvas.drawLine(w / 2, hy, bx, v.height, p.line)
  }
  const phase = hi ? ((now / 1000) * V.horizonScrollPerSec) % 1 : 0
  const nh = V.horizonLines
  for (let i = 0; i < nh; i++) {
    const f = (i + phase) / nh
    const y = hy + (v.height - hy) * f * f
    setPaint(p.line, 'floorGrid', 0.12 + 0.4 * f)
    canvas.drawLine(0, y, w, y, p.line)
  }
  // ligne d'horizon lumineuse
  p.line.setStrokeWidth(2)
  setPaint(p.line, 'mountainEdge', 0.9)
  canvas.drawLine(0, hy, w, hy, p.line)
}

function drawFloor(canvas: SkCanvas, s: GameState, v: BoardView, now: number, selected: RobotType | null): void {
  if (!floorMatrix) return
  const p = getPaints()
  const sh = getShapes()
  const k = 1 / v.frontCell // 1 px écran (au premier rang) en unités « case »
  canvas.save()
  canvas.concat(floorMatrix)
  for (let lane = 0; lane < v.lanes; lane++) {
    fillShape(canvas, sh.unitRect, 0, lane, v.cols, 1, lane % 2 === 0 ? 'lane' : 'laneAlt', 0.96)
  }
  fillShape(canvas, sh.unitRect, v.cols, 0, v.span - v.cols, v.lanes, 'spawnZone', 0.7)
  p.line.setStrokeWidth(G.gridLineWidth * k)
  setPaint(p.line, 'gridLine', 0.7)
  for (let col = 1; col < v.cols; col++) canvas.drawLine(col, 0, col, v.lanes, p.line)
  for (let lane = 1; lane < v.lanes; lane++) canvas.drawLine(0, lane, v.cols, lane, p.line)
  // bord du plateau
  p.stroke.setStrokeWidth(2 * k)
  canvas.drawRect(Skia.XYWHRect(0, 0, v.span, v.lanes), setPaint(p.stroke, 'floorGrid', 0.8))
  // ligne de défense, pulse + halo
  const pulse = 0.6 + 0.4 * Math.sin(now / 300)
  p.line.setStrokeWidth(G.baseLineWidth * 3.5 * k)
  setPaint(p.line, 'baseLine', pulse * 0.2)
  canvas.drawLine(0, 0, 0, v.lanes, p.line)
  p.line.setStrokeWidth(G.baseLineWidth * k)
  setPaint(p.line, 'baseLine', pulse)
  canvas.drawLine(0, 0, 0, v.lanes, p.line)
  if (s.status === 'playing') drawWavePulse(canvas, v, now, k)
  if (s.status === 'playing') drawWaveClear(canvas, v, now, k)
  if (s.status === 'playing') drawBossSpawnFloor(canvas, v, now, k)
  if (s.status === 'playing') drawArrivalWarnings(canvas, s, v, now, k)
  if (s.status === 'playing') drawBaseThreats(canvas, s, v, now, k)
  if (selected && s.status === 'playing') drawPlacementGhosts(canvas, s, v, now, selected)
  if (selected && s.status === 'playing' && !s.paused) drawCellPress(canvas, s, v, now, selected, k)
  if (s.status === 'playing' && !s.paused) drawRecycleCell(canvas, s, now, k)
  if (s.status === 'playing' && !s.paused) drawCellDeny(canvas, now, k)
  canvas.restore()
}

/** Balayage néon sur la grille au départ d'une vague (droite → gauche, visuel seul sans allocation). */
function drawWavePulse(canvas: SkCanvas, v: BoardView, now: number, k: number): void {
  const prog = wavePulseProgress(now)
  if (prog < 0) return
  const p = getPaints()
  const sh = getShapes()
  const frontX = wavePulseSweepX(prog, v.span)
  const fade = Math.sin(prog * Math.PI)
  const bandX = Math.max(0, frontX)
  const bandW = Math.min(F.wavePulseBandCells, v.span - bandX)
  if (bandW > 0.01) {
    fillShape(canvas, sh.unitRect, bandX, 0, bandW, v.lanes, 'warn', F.wavePulseAlpha * fade)
  }
  // ligne de front lumineuse
  p.line.setStrokeWidth(2.6 * k)
  setPaint(p.line, 'hitFlash', 0.65 * fade)
  canvas.drawLine(frontX, 0, frontX, v.lanes, p.line)
  p.line.setStrokeWidth(5.5 * k)
  setPaint(p.line, 'warn', 0.35 * fade)
  canvas.drawLine(frontX, 0, frontX, v.lanes, p.line)
  // halo bref sur la zone d'arrivée à droite
  if (prog < 0.45) {
    const zone = Math.max(v.span - v.cols, 0.3)
    const za = (1 - prog / 0.45) * 0.32
    fillShape(canvas, sh.unitRect, v.cols, 0, zone, v.lanes, 'warn', za)
  }
}

/** Balayage défensif gauche → droite lorsqu'une vague est repoussée + éclat de la ligne de base (visuel seul, sans allocation). */
function drawWaveClear(canvas: SkCanvas, v: BoardView, now: number, k: number): void {
  const prog = waveClearProgress(now)
  if (prog < 0) return
  const p = getPaints()
  const sh = getShapes()
  const frontX = waveClearSweepX(prog, v.span)
  const fade = Math.sin(prog * Math.PI)
  const bandX = Math.max(0, frontX - F.waveClearBandCells)
  const bandW = Math.min(frontX, v.span) - bandX
  if (bandW > 0.01) {
    fillShape(canvas, sh.unitRect, bandX, 0, bandW, v.lanes, 'accent', F.waveClearAlpha * fade)
  }
  // ligne de front lumineuse (accent + cœur blanc lisible sans couleur)
  p.line.setStrokeWidth(5.5 * k)
  setPaint(p.line, 'accent', 0.42 * fade)
  canvas.drawLine(frontX, 0, frontX, v.lanes, p.line)
  p.line.setStrokeWidth(1.8 * k)
  setPaint(p.line, 'hitFlash', 0.72 * fade)
  canvas.drawLine(frontX, 0, frontX, v.lanes, p.line)
  // éclat bref sur la ligne de base au moment où le secteur redevient calme
  if (prog < 0.45) {
    const ba = (1 - prog / 0.45) * 0.75
    p.line.setStrokeWidth(G.baseLineWidth * 3.8 * k)
    setPaint(p.line, 'accent', ba * 0.4)
    canvas.drawLine(0, 0, 0, v.lanes, p.line)
    p.line.setStrokeWidth(G.baseLineWidth * 1.4 * k)
    setPaint(p.line, 'hitFlash', ba)
    canvas.drawLine(0, 0, 0, v.lanes, p.line)
  }
}

/** Couloir mis en alerte à l'arrivée du Boss (bande pulsée + double chevron « au bord droit, lisible sans couleur). */
function drawBossSpawnFloor(canvas: SkCanvas, v: BoardView, now: number, k: number): void {
  const prog = bossSpawnProgress(now)
  if (prog < 0) return
  const lane = bossSpawn.lane
  if (lane < 0 || lane >= v.lanes) return
  const p = getPaints()
  const sh = getShapes()
  const fade = 1 - prog
  const pulse = 0.45 + 0.55 * Math.abs(Math.sin(prog * Math.PI * 3))
  const alpha = fade * pulse
  fillShape(canvas, sh.unitRect, 0, lane + 0.03, v.span, 0.94, 'boss', 0.24 * alpha)
  p.line.setStrokeWidth(2.2 * k)
  setPaint(p.line, 'boss', 0.85 * alpha)
  canvas.drawLine(0, lane + 0.03, v.span, lane + 0.03, p.line)
  canvas.drawLine(0, lane + 0.97, v.span, lane + 0.97, p.line)
  // double chevron pointé vers la base sur le bord d'apparition
  const zone = Math.max(v.span - v.cols, 0.3)
  const h = 0.24
  p.line.setStrokeWidth(3.2 * k)
  setPaint(p.line, 'hitFlash', 0.9 * alpha)
  for (let i = 0; i < 2; i++) {
    const cx = v.cols + zone * (0.25 + i * 0.32)
    canvas.drawLine(cx + h * 0.75, lane + 0.5 - h, cx, lane + 0.5, p.line)
    canvas.drawLine(cx, lane + 0.5, cx + h * 0.75, lane + 0.5 + h, p.line)
  }
}

/**
 * Alerte d'arrivée : sur le bord droit du couloir où un alien va apparaître (≈ 2 s avant), bande rouge + chevron « ‹ »
 * qui clignotent de plus en plus fort. Lecture seule (src/game/arrivals.ts) : ne change ni la partie ni le score.
 */
function drawArrivalWarnings(canvas: SkCanvas, s: GameState, v: BoardView, now: number, k: number): void {
  if (arrivals.length !== v.lanes) arrivals = new Float32Array(v.lanes)
  if (upcomingSpawnLanes(s, arrivals) === 0) return
  const p = getPaints()
  const sh = getShapes()
  const zone = Math.max(v.span - v.cols, 0.3)
  const blink = 0.5 + 0.5 * Math.sin((now / F.arrivalBlinkMs) * TAU)
  p.line.setStrokeWidth(F.arrivalStrokePx * k)
  for (let lane = 0; lane < v.lanes; lane++) {
    const w = arrivals[lane]
    if (w <= 0) continue
    const a = F.arrivalAlpha * (0.35 + 0.65 * w) * (0.55 + 0.45 * blink)
    fillShape(canvas, sh.unitRect, v.cols, lane + 0.08, zone, 0.84, 'baseLine', a * 0.35)
    // chevron pointé vers la base (gauche)
    const cx = v.cols + zone * 0.35
    const h = 0.22
    setPaint(p.line, 'baseLine', a)
    canvas.drawLine(cx + h * 0.8, lane + 0.5 - h, cx, lane + 0.5, p.line)
    canvas.drawLine(cx, lane + 0.5, cx + h * 0.8, lane + 0.5 + h, p.line)
  }
}

/**
 * Alerte « base menacée » : quand un alien arrive à moins de 2 cases de la ligne de défense, le bout gauche de son couloir
 * clignote en rouge (bande + ligne épaissie), de plus en plus fort à mesure qu'il approche. Lecture seule
 * (src/game/threat.ts) : ne change ni la partie ni le score.
 */
function drawBaseThreats(canvas: SkCanvas, s: GameState, v: BoardView, now: number, k: number): void {
  if (threats.length !== v.lanes) threats = new Float32Array(v.lanes)
  if (baseThreatLanes(s, threats, F.threatCells) === 0) return
  const p = getPaints()
  const sh = getShapes()
  const blink = 0.5 + 0.5 * Math.sin((now / F.threatBlinkMs) * TAU)
  p.line.setStrokeWidth(G.baseLineWidth * F.threatLineMul * k)
  for (let lane = 0; lane < v.lanes; lane++) {
    const w = threats[lane]
    if (w <= 0) continue
    const a = F.threatAlpha * (0.4 + 0.6 * w) * (0.5 + 0.5 * blink)
    fillShape(canvas, sh.unitRect, 0, lane + 0.04, F.threatBandCells, 0.92, 'baseLine', a * 0.4)
    setPaint(p.line, 'baseLine', a)
    canvas.drawLine(0, lane + 0.04, 0, lane + 0.96, p.line)
  }
}

/** Cases libres : pastilles pulsées (vert = on peut poser maintenant, rouge = énergie ou recharge insuffisante). */
function drawPlacementGhosts(canvas: SkCanvas, s: GameState, v: BoardView, now: number, type: RobotType): void {
  const sh = getShapes()
  const need = v.lanes * v.cols
  if (occupancy.length !== need) occupancy = new Uint8Array(need)
  else occupancy.fill(0)
  for (const r of s.robots) {
    const i = r.lane * v.cols + r.col
    if (i >= 0 && i < need) occupancy[i] = 1
  }
  const ok = s.energy >= GAME_CONFIG.robots[type].cost && cooldownRemainingMs(s, type) <= 0
  const color: ColorKey = ok ? 'ghost' : 'ghostBad'
  const a = F.ghostAlpha * (0.55 + 0.45 * Math.sin((now / F.ghostPulseMs) * TAU))
  const inset = 0.07
  for (let lane = 0; lane < v.lanes; lane++) {
    for (let col = 0; col < v.cols; col++) {
      if (occupancy[lane * v.cols + col]) continue
      fillShape(canvas, sh.unitRect, col + inset, lane + inset, 1 - 2 * inset, 1 - 2 * inset, color, a)
    }
  }
}

/** Case en cours d'appui long pour recycler : remplissage doré progressif + cadre (visuel seul). */
function hasHeldRobot(s: GameState): boolean {
  if (!recycleHold.active) return false
  for (const r of s.robots) {
    if (r.lane === recycleHold.lane && r.col === recycleHold.col) return true
  }
  return false
}

/** Case vide sous le doigt : cadre de visée + couleur du robot (ou rouge si bloqué) + ligne de mire du Laser (visuel seul). */
function drawCellPress(canvas: SkCanvas, s: GameState, v: BoardView, now: number, type: RobotType, k: number): void {
  if (!cellPress.active) return
  const { lane, col } = cellPress
  if (lane < 0 || lane >= v.lanes || col < 0 || col >= v.cols) return
  for (const r of s.robots) {
    if (r.lane === lane && r.col === col) return
  }
  const p = getPaints()
  const sh = getShapes()
  const ok = s.energy >= GAME_CONFIG.robots[type].cost && cooldownRemainingMs(s, type) <= 0
  const color: ColorKey = ok ? ROBOT_COLOR[type] : 'ghostBad'
  const inset = 0.05
  const span = 1 - 2 * inset
  fillShape(canvas, sh.unitRect, col + inset, lane + inset, span, span, color, F.cellPressFillAlpha)
  p.stroke.setStrokeWidth(2.6 * k)
  canvas.drawRect(
    Skia.XYWHRect(col + inset, lane + inset, span, span),
    setPaint(p.stroke, color, F.cellPressStrokeAlpha),
  )
  // coins de mire pour ancrer la visée sur mobile
  const tick = 0.16
  p.line.setStrokeWidth(2.2 * k)
  setPaint(p.line, 'light', ok ? 0.85 : 0.65)
  canvas.drawLine(col + 0.12, lane + 0.12, col + 0.12 + tick, lane + 0.12, p.line)
  canvas.drawLine(col + 0.12, lane + 0.12, col + 0.12, lane + 0.12 + tick, p.line)
  canvas.drawLine(col + 0.88, lane + 0.88, col + 0.88 - tick, lane + 0.88, p.line)
  canvas.drawLine(col + 0.88, lane + 0.88, col + 0.88, lane + 0.88 - tick, p.line)
  // ligne de mire le long du couloir quand un Laser posable est visé
  if (ok && type === 'laser') {
    const pulse = 0.7 + 0.3 * Math.sin(now / 120)
    p.line.setStrokeWidth(2.4 * k)
    setPaint(p.line, color, F.cellPressLaneAlpha * pulse)
    canvas.drawLine(col + 0.85, lane + 0.5, v.span, lane + 0.5, p.line)
  }
}

/** Éclair de refus directement sur la case touchée (cadre + croix ✕, lisible sans couleur ; visuel seul). */
function drawCellDeny(canvas: SkCanvas, now: number, k: number): void {
  const a = cellDenyAlpha(now)
  if (a <= 0) return
  const p = getPaints()
  const sh = getShapes()
  const inset = 0.05
  const span = 1 - 2 * inset
  const { col, lane } = cellDeny
  fillShape(canvas, sh.unitRect, col + inset, lane + inset, span, span, 'ghostBad', F.cellDenyFillAlpha * a)
  p.stroke.setStrokeWidth(2.8 * k)
  canvas.drawRect(Skia.XYWHRect(col + inset, lane + inset, span, span), setPaint(p.stroke, 'ghostBad', a))
  p.line.setStrokeWidth(2.6 * k)
  setPaint(p.line, 'ghostBad', a)
  canvas.drawLine(col + 0.28, lane + 0.28, col + 0.72, lane + 0.72, p.line)
  canvas.drawLine(col + 0.72, lane + 0.28, col + 0.28, lane + 0.72, p.line)
}

function drawRecycleCell(canvas: SkCanvas, s: GameState, now: number, k: number): void {
  const prog = recycleHoldProgress(now)
  if (prog <= 0 || !hasHeldRobot(s)) return
  const p = getPaints()
  const sh = getShapes()
  const inset = 0.05
  const span = 1 - 2 * inset
  fillShape(canvas, sh.unitRect, recycleHold.col + inset, recycleHold.lane + inset, span, span, 'gold', F.recycleHoldAlpha * (0.25 + 0.75 * prog))
  p.stroke.setStrokeWidth(2.5 * k)
  canvas.drawRect(
    Skia.XYWHRect(recycleHold.col + inset, recycleHold.lane + inset, span, span),
    setPaint(p.stroke, 'gold', 0.45 + 0.55 * prog),
  )
}

// ------------------------------------------------------------------ entités
function shadow(canvas: SkCanvas, x: number, y: number, cs: number, w: number, hi: boolean): void {
  const sh = getShapes()
  if (hi) fillShape(canvas, sh.ring, x, y, cs * w * 1.35, cs * w * 0.42, 'hpBack', 0.22)
  fillShape(canvas, sh.ring, x, y, cs * w, cs * w * 0.3, 'hpBack', 0.5)
}

function drawRobot(canvas: SkCanvas, s: GameState, r: Robot, v: BoardView, now: number, layers: number, hi: boolean) {
  const p = getPaints()
  const sh = getShapes()
  const tr = track(r.id, r.hp, now, frameNo)
  projectPoint(v, r.col + 0.5, r.lane + 0.5, P)
  const cs = P.s
  const color = ROBOT_COLOR[r.type]
  const pop = popScale(tr, now)
  const scale = cs * G.robotScale * pop
  const bob = Math.sin((now / F.idleBobMs) * TAU + r.id) * F.idleBobCells * cs
  const holdP = s.status === 'playing' && !s.paused && recycleHold.active && r.lane === recycleHold.lane && r.col === recycleHold.col ? recycleHoldProgress(now) : 0
  const holdJitter = holdP > 0 ? Math.sin(now * 0.07) * holdP * F.recycleShakeCells * cs : 0
  const x = P.x + holdJitter
  const y = P.y - V.standLift * cs + bob
  const fl = flashAlpha(tr, now)
  const stroke = G.strokeWidth
  shadow(canvas, x, P.y + 0.3 * cs, cs, 0.32 * pop, hi)
  if (r.type === 'generator') {
    const charge = generatorCharge(s.tick, r.nextActionTick, GEN_INTERVAL_TICKS)
    const surge = generatorSurge(charge, now)
    drawVolume(canvas, sh.generator, x, y, scale, color, stroke, layers, hi)
    fillShape(canvas, sh.generatorCore, x, y, scale, scale, color, 0.3 + 0.7 * charge)
    if (surge > 0) fillShape(canvas, sh.generatorCore, x, y, scale, scale, 'hitFlash', surge * 0.65)
    if (charge > 0) {
      const bw = cs * F.genBarWidth
      const left = x - bw / 2
      const top = y + F.genBarOffset * cs
      fillShape(canvas, sh.unitRect, left - 1, top - 1, bw + 2, F.genBarHeight + 2, 'hpBack', 0.78)
      fillShape(canvas, sh.unitRect, left, top, bw * charge, F.genBarHeight, surge > 0 ? 'gold' : color, 0.92)
      if (charge > 0.08) {
        fillShape(canvas, sh.unitRect, left + bw * charge - 2, top, 2, F.genBarHeight, 'hitFlash', 0.85)
      }
    }
    if (fl > 0) flashShape(canvas, sh.generator, x, y, scale, fl * 0.8)
  } else if (r.type === 'laser') {
    const firing = laserTarget(s, r) !== null
    const heat = updateLaserHeat(tr, firing, now, s.paused || s.status !== 'playing')
    const overheat = laserOverheatPulse(heat, now)
    let kick = 0
    let muzzle = 0
    if (firing) {
      const phase = ((now + r.id * 37) % F.recoilMs) / F.recoilMs
      kick = (1 - phase) * F.recoilCells * cs
      muzzle = phase < 0.45 ? 1 - phase / 0.45 : 0
    }
    const rx = x - kick
    drawVolume(canvas, sh.laser, rx, y, scale, color, stroke, layers, hi)
    const idleScan = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(now / 520 + r.id))
    fillShape(canvas, sh.laserEye, rx, y, scale, scale, overheat > 0 ? 'gold' : color, firing ? 1 : idleScan)
    if (heat > 0.15) {
      fillShape(canvas, sh.laserEye, rx, y, scale * 0.65, scale * 0.65, 'hitFlash', Math.min(0.85, heat * 0.75 + overheat * 0.25))
    }
    if (heat > 0.1) {
      fillShape(
        canvas,
        sh.unitRect,
        rx + 0.14 * scale,
        y - 0.08 * scale,
        0.26 * scale,
        0.12 * scale,
        overheat > 0 ? 'gold' : 'laserBeam',
        Math.min(0.9, 0.18 + 0.52 * heat + 0.2 * overheat),
      )
    }
    if (muzzle > 0) {
      const mr = cs * F.muzzleRadius * (0.6 + 0.8 * muzzle) * (1 + 0.25 * heat)
      canvas.drawCircle(rx + 0.42 * scale, y - 0.02 * scale, mr, setPaint(p.fill, overheat > 0 ? 'gold' : 'laserBeam', muzzle))
      canvas.drawCircle(rx + 0.42 * scale, y - 0.02 * scale, mr * 0.5, setPaint(p.fill, 'hitFlash', muzzle))
    }
    if (heat > 0.04) {
      const bw = cs * F.laserBarWidth
      const left = x - bw / 2
      const top = y + F.laserBarOffset * cs
      const barColor: ColorKey = overheat > 0 ? 'danger' : heat > 0.5 ? 'warn' : color
      fillShape(canvas, sh.unitRect, left - 1, top - 1, bw + 2, F.laserBarHeight + 2, 'hpBack', 0.78)
      fillShape(canvas, sh.unitRect, left, top, bw * heat, F.laserBarHeight, barColor, 0.92)
      if (heat > 0.08) {
        fillShape(canvas, sh.unitRect, left + bw * heat - 2, top, 2, F.laserBarHeight, 'hitFlash', 0.85)
      }
    }
    if (fl > 0) flashShape(canvas, sh.laser, rx, y, scale, fl * 0.8)
  } else {
    const wear = shieldWearStage(r.hp, r.maxHp)
    const crit = shieldCriticalPulse(wear, now)
    drawVolume(canvas, sh.shield, x, y, scale, color, stroke, layers, hi)
    drawShapeMarks(canvas, x, y, scale, color, wear === 2 ? 0.55 : wear === 1 ? 0.8 : 1)
    if (wear < 2) {
      const shine = (now / 1400 + r.id * 0.17) % 1
      p.line.setStrokeWidth(2)
      setPaint(p.line, 'hitFlash', (wear === 0 ? 0.35 : 0.2) * Math.sin(shine * Math.PI))
      canvas.drawLine(
        x - 0.14 * scale,
        y + (0.36 - shine * 0.72) * scale,
        x + 0.14 * scale,
        y + (0.2 - shine * 0.72) * scale,
        p.line,
      )
    }
    if (wear !== 0) {
      drawShieldCracks(canvas, x, y, scale, wear, crit)
    }
    if (crit > 0) {
      fillShape(canvas, sh.shield, x, y, scale, scale, 'danger', crit * 0.22)
    }
    if (fl > 0) flashShape(canvas, sh.shield, x, y, scale, fl * 0.8)
  }
  if (r.hp < r.maxHp) hpBar(canvas, x, y, cs, r.hp / r.maxHp, 'hpRobot')
}

function drawShapeMarks(canvas: SkCanvas, x: number, y: number, scale: number, color: ColorKey, alpha = 1): void {
  const p = getPaints()
  const sh = getShapes()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scale, scale)
  p.stroke.setStrokeWidth((G.strokeWidth * 0.75) / scale)
  canvas.drawPath(sh.shieldMarks, setPaint(p.stroke, color, alpha))
  canvas.restore()
}

function drawShieldCracks(
  canvas: SkCanvas,
  x: number,
  y: number,
  scale: number,
  wear: 1 | 2,
  crit: number,
): void {
  const p = getPaints()
  const sh = getShapes()
  canvas.save()
  canvas.translate(x, y)
  canvas.scale(scale, scale)
  p.stroke.setStrokeWidth((G.strokeWidth * 0.9) / scale)
  canvas.drawPath(sh.shieldCracks1, setPaint(p.stroke, 'hpBack', 0.85))
  if (wear === 2) canvas.drawPath(sh.shieldCracks2, setPaint(p.stroke, 'hpBack', 0.9))
  p.stroke.setStrokeWidth((G.strokeWidth * 0.45) / scale)
  const crackColor: ColorKey = wear === 2 ? 'danger' : 'warn'
  const crackAlpha = wear === 2 ? 0.65 + 0.35 * crit : 0.75
  canvas.drawPath(sh.shieldCracks1, setPaint(p.stroke, crackColor, crackAlpha))
  if (wear === 2) {
    canvas.drawPath(sh.shieldCracks2, setPaint(p.stroke, crackColor, crackAlpha))
    p.stroke.setStrokeWidth((G.strokeWidth * 0.8) / scale)
    canvas.drawPath(sh.shield, setPaint(p.stroke, 'danger', crit * 0.85))
  }
  canvas.restore()
}

function drawBeam(canvas: SkCanvas, s: GameState, r: Robot, v: BoardView, now: number, hi: boolean): void {
  const t = laserTarget(s, r)
  if (!t) return
  const p = getPaints()
  const sh = getShapes()
  const heat = trackedHeat(r.id)
  const beamColor: ColorKey = heat >= F.laserOverheatStart ? 'gold' : 'laserBeam'
  projectPoint(v, r.col + 0.9, r.lane + 0.5, P)
  projectPoint(v, t.x, r.lane + 0.5, Q)
  const y0 = P.y - V.standLift * P.s - 0.02 * P.s
  const y1 = Q.y - laserTargetElevationOffset(t.type) * Q.s
  const flicker = 0.75 + 0.25 * Math.sin(now / 40)
  if (hi) {
    p.glow.setStrokeWidth(G.beamGlowWidth * (1 + 0.2 * heat))
    canvas.drawLine(P.x, y0, Q.x, y1, setPaint(p.glow, beamColor, 0.7 * flicker))
  } else {
    p.line.setStrokeWidth(G.beamGlowWidth * (1 + 0.15 * heat))
    canvas.drawLine(P.x, y0, Q.x, y1, setPaint(p.line, beamColor, G.beamGlowAlpha * flicker))
  }
  p.line.setStrokeWidth(G.beamWidth)
  canvas.drawLine(P.x, y0, Q.x, y1, setPaint(p.line, beamColor, flicker))
  p.line.setStrokeWidth(1)
  canvas.drawLine(P.x, y0, Q.x, y1, setPaint(p.line, 'hitFlash', (0.7 + 0.25 * heat) * flicker))

  // impulsions d'énergie qui filent du canon vers la cible (zéro allocation)
  const dx = Q.x - P.x
  const dy = y1 - y0
  const pulseCount = hi ? F.beamPulseCount : 1
  for (let i = 0; i < pulseCount; i++) {
    const k1 = laserBeamPulseProgress(now, r.id, i, pulseCount, heat)
    const k0 = Math.max(0, k1 - F.beamPulseLengthFrac)
    const ax = P.x + dx * k0
    const ay = y0 + dy * k0
    const bx = P.x + dx * k1
    const by = y0 + dy * k1
    p.line.setStrokeWidth(G.beamWidth * (1.45 + 0.35 * heat))
    canvas.drawLine(ax, ay, bx, by, setPaint(p.line, beamColor, 0.9))
    p.line.setStrokeWidth(1.8)
    canvas.drawLine(ax, ay, bx, by, setPaint(p.line, 'hitFlash', 0.95))
  }

  // étoile d'impact tournante et cœur incandescent sur le point de contact
  const impact = laserImpactPulse(now, t.id, heat)
  const starR = Q.s * F.beamImpactStarScale * (0.75 + 0.45 * impact)
  if (hi) {
    canvas.drawCircle(Q.x, y1, starR * 0.85, setPaint(p.fill, beamColor, 0.3 + 0.28 * impact))
  }
  canvas.save()
  canvas.translate(Q.x, y1)
  canvas.rotate(((now / 14) + t.id * 43) % 360, 0, 0)
  canvas.scale(starR, starR)
  p.stroke.setStrokeWidth((G.strokeWidth * 0.85) / starR)
  canvas.drawPath(sh.laserImpactStar, setPaint(p.stroke, beamColor, 0.72 + 0.28 * impact))
  canvas.scale(0.58, 0.58)
  p.stroke.setStrokeWidth((G.strokeWidth * 0.65) / (starR * 0.58))
  canvas.drawPath(sh.laserImpactStar, setPaint(p.stroke, 'hitFlash', 0.8 + 0.2 * impact))
  canvas.restore()
  canvas.drawCircle(Q.x, y1, Q.s * (0.065 + 0.03 * heat) * (0.75 + 0.5 * impact), setPaint(p.fill, 'hitFlash', 0.92))
}

/**
 * Réticule de verrouillage arcade sur chaque alien pris pour cible par au moins un laser du couloir.
 * Dédupliqué par alien (même si plusieurs lasers le visent) et sans allocation. Visuel seul.
 */
function drawLaserLocks(canvas: SkCanvas, s: GameState, lane: number, v: BoardView, now: number): void {
  const p = getPaints()
  const sh = getShapes()
  for (const a of s.aliens) {
    if (a.lane !== lane) continue
    let locked = false
    let maxHeat = 0
    for (const r of s.robots) {
      if (r.lane !== lane || r.type !== 'laser') continue
      if (laserTarget(s, r) === a) {
        locked = true
        const h = trackedHeat(r.id)
        if (h > maxHeat) maxHeat = h
      }
    }
    if (!locked) continue
    projectPoint(v, a.x, a.lane + 0.5, P)
    const cs = P.s
    let y = P.y - V.standLift * cs
    let baseRad = cs * F.laserReticleScale
    if (a.type === 'boss') {
      y = P.y - 0.45 * cs
      baseRad *= 1.45
    } else if (a.type === 'flyer') {
      y -= G.flyerLift * cs
    }
    const rad = baseRad * (1.1 - 0.16 * maxHeat + 0.04 * Math.sin(now / 140))
    const col: ColorKey = maxHeat >= F.laserOverheatStart ? 'gold' : 'laserBeam'
    canvas.save()
    canvas.translate(P.x, y)
    canvas.rotate(((now / 26) + a.id * 29) % 360, 0, 0)
    canvas.scale(rad, rad)
    p.stroke.setStrokeWidth((G.strokeWidth * 0.9) / rad)
    canvas.drawPath(sh.laserReticle, setPaint(p.stroke, col, 0.65 + 0.35 * maxHeat))
    canvas.restore()
  }
}

function drawAlien(
  canvas: SkCanvas,
  a: Alien,
  v: BoardView,
  now: number,
  layers: number,
  hi: boolean,
  bossLabel: string | null,
  font: ReturnType<typeof getFont>,
): void {
  const p = getPaints()
  const sh = getShapes()
  const tr = track(ALIEN_ID_OFFSET + a.id, a.hp, now, frameNo)
  const fl = flashAlpha(tr, now)
  projectPoint(v, a.x, a.lane + 0.5, P)
  const cs = P.s
  const x = P.x
  const floorY = P.y
  let y = floorY - V.standLift * cs
  const color = ALIEN_COLOR[a.type]
  const pop = popScale(tr, now)
  let scale = cs * G.alienScale * pop
  const stroke = G.strokeWidth
  if (a.type === 'boss') {
    scale = cs * G.bossScale * 0.55 * pop
    const bob = Math.sin(now / 260 + a.id) * 0.05 * cs
    shadow(canvas, x, floorY + 0.3 * cs, cs, 0.75, hi)
    y = floorY - 0.45 * cs + bob
    drawSaucer(canvas, x, y, scale, now, hi, fl)
    if (font && bossLabel) {
      canvas.drawText(bossLabel, x - scale * 0.6, y - scale * 0.75, setPaint(p.fill, 'boss', 1), font)
    }
    if (a.hp < a.maxHp) hpBar(canvas, x, y - scale * 0.35, cs * 1.6, a.hp / a.maxHp, 'hpAlien')
    return
  }
  if (a.type === 'flyer') {
    const flap = 1 + F.flapAmount * Math.sin((now / 1000) * F.flapHz * TAU + a.id)
    const bob = Math.sin(now / 200 + a.id) * 0.04 * cs
    const pulse = flyerHoverPulse(now, a.id)
    const groundY = floorY + 0.3 * cs
    shadow(canvas, x, groundY, cs, 0.2, hi)
    // anneau d'ancrage antigrav au sol : rend immédiatement lisible la case exacte survolée
    const ringR = cs * F.flyerAnchorRadius * (0.9 + 0.16 * pulse)
    canvas.save()
    canvas.translate(x, groundY)
    canvas.scale(ringR, ringR * 0.45)
    p.stroke.setStrokeWidth((G.strokeWidth * 0.8) / ringR)
    canvas.drawPath(sh.ring, setPaint(p.stroke, color, 0.32 + 0.3 * pulse))
    canvas.restore()
    y -= G.flyerLift * cs - bob
    // fil d'altitude discret reliant le Volant à son ancrage au sol
    p.line.setStrokeWidth(1.2)
    canvas.drawLine(x, y + 0.14 * scale, x, groundY, setPaint(p.line, color, 0.18 + 0.14 * pulse))
    // impulsion de réacteur à l'arrière des ailes delta
    const thrustX = x + 0.26 * scale
    if (hi) {
      canvas.drawCircle(thrustX, y, scale * (0.085 + 0.035 * pulse), setPaint(p.fill, color, 0.42 + 0.22 * pulse))
    }
    canvas.drawCircle(thrustX, y, scale * (0.042 + 0.02 * pulse), setPaint(p.fill, 'hitFlash', 0.72 + 0.25 * pulse))
    drawVolume(canvas, sh.flyer, x, y, scale, color, stroke, layers, hi, flap)
    fillShape(canvas, sh.flyerEye, x, y, scale, scale, 'alienEye', 1)
    if (fl > 0) flashShape(canvas, sh.flyer, x, y, scale, fl * 0.8, flap)
  } else if (a.type === 'tank') {
    const stomp = Math.abs(Math.sin(now / F.tankStompPeriodMs + a.id)) * 0.035 * cs
    const impact = tankStompImpact(now, a.id)
    const armor = tankArmorStage(a.hp, a.maxHp)
    const groundY = floorY + 0.3 * cs
    shadow(canvas, x, groundY, cs, 0.36, hi)
    // onde de pas lourd au contact du sol
    if (impact > 0) {
      const stepR = cs * (0.28 + 0.16 * (1 - impact))
      canvas.save()
      canvas.translate(x, groundY)
      canvas.scale(stepR, stepR * 0.45)
      p.stroke.setStrokeWidth((G.strokeWidth * 1.1) / stepR)
      canvas.drawPath(sh.ring, setPaint(p.stroke, color, 0.42 * impact))
      canvas.restore()
    }
    y -= stomp
    drawVolume(canvas, sh.tank, x, y, scale, color, stroke * 1.6, layers, hi)
    // plaques de blindage et usure progressive selon les PV restants
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(scale, scale)
    if (armor === 0) {
      p.stroke.setStrokeWidth((stroke * 0.9) / scale)
      canvas.drawPath(sh.tankArmor, setPaint(p.stroke, 'light', 0.28))
    } else if (armor === 1) {
      p.stroke.setStrokeWidth((stroke * 0.7) / scale)
      canvas.drawPath(sh.tankArmor, setPaint(p.stroke, 'light', 0.12))
      p.stroke.setStrokeWidth((stroke * 0.95) / scale)
      canvas.drawPath(sh.tankCracks, setPaint(p.stroke, 'gold', 0.82))
    } else {
      const crit = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((now / F.shieldCriticalPulseMs) * TAU + a.id))
      p.stroke.setStrokeWidth((stroke * 1.1) / scale)
      canvas.drawPath(sh.tankCracks, setPaint(p.stroke, 'danger', 0.5 + 0.5 * crit))
      p.stroke.setStrokeWidth((stroke * 0.85) / scale)
      canvas.drawPath(sh.tank, setPaint(p.stroke, 'danger', crit * 0.75))
    }
    canvas.restore()
    fillShape(canvas, sh.tankEyes, x, y, scale, scale, 'alienEye', 0.9)
    if (fl > 0) flashShape(canvas, sh.tank, x, y, scale, fl * 0.8)
  } else {
    const bob = Math.sin(now / 90 + a.id) * 0.04 * cs
    const dash = fastDashPulse(now, a.id)
    const stretchX = fastStretchX(dash)
    const squashY = 1 - 0.04 * dash
    // lignes de vitesse dynamiques, plus longues et lumineuses en plein dash
    p.line.setStrokeWidth(2 + dash * 0.8)
    for (let i = 0; i < F.speedLines; i++) {
      const k = (now / 160 + i * 0.37 + a.id * 0.11) % 1
      const ly = y + (i - (F.speedLines - 1) / 2) * 0.11 * cs
      setPaint(p.line, color, (0.45 + 0.35 * dash) * (1 - k))
      canvas.drawLine(x + (0.28 + k * 0.1) * cs, ly, x + (0.45 + (0.4 + 0.28 * dash) * k) * cs, ly, p.line)
    }
    shadow(canvas, x, floorY + 0.3 * cs, cs, 0.2, hi)
    y += bob
    // images rémanentes (traînée fantôme) derrière la soucoupe
    const ghosts = hi ? F.fastAfterimages : 1
    for (let g = ghosts; g >= 1; g--) {
      const gx = x + g * F.fastAfterimageStep * (0.75 + 0.45 * dash) * cs
      const alpha = (0.18 + 0.22 * dash) / g
      canvas.save()
      canvas.translate(gx, y)
      canvas.scale(scale * stretchX, scale * squashY)
      canvas.drawPath(sh.fast, setPaint(p.fill, color, alpha))
      canvas.restore()
    }
    // propulseur arrière et chevrons de vitesse << (lisible sans couleur)
    const jetX = x + 0.32 * scale * stretchX
    if (hi) {
      canvas.drawCircle(jetX, y, scale * (0.075 + 0.045 * dash), setPaint(p.fill, color, 0.38 + 0.32 * dash))
    }
    canvas.drawCircle(jetX, y, scale * (0.036 + 0.024 * dash), setPaint(p.fill, 'hitFlash', 0.65 + 0.35 * dash))
    canvas.save()
    canvas.translate(x + 0.04 * dash * cs, y)
    canvas.scale(scale, scale)
    p.stroke.setStrokeWidth((stroke * (0.85 + 0.25 * dash)) / scale)
    canvas.drawPath(sh.fastChevron, setPaint(p.stroke, color, 0.35 + 0.55 * dash))
    canvas.restore()
    // soucoupe avec léger étirement horizontal pendant l'impulsion de dash
    if (dash > 0) {
      canvas.save()
      canvas.translate(x, y)
      canvas.scale(stretchX, squashY)
      drawVolume(canvas, sh.fast, 0, 0, scale, color, stroke, layers, hi)
      fillShape(canvas, sh.fastEyes, 0, 0, scale, scale, 'alienEye', 1)
      if (fl > 0) flashShape(canvas, sh.fast, 0, 0, scale, fl * 0.8)
      canvas.restore()
    } else {
      drawVolume(canvas, sh.fast, x, y, scale, color, stroke, layers, hi)
      fillShape(canvas, sh.fastEyes, x, y, scale, scale, 'alienEye', 1)
      if (fl > 0) flashShape(canvas, sh.fast, x, y, scale, fl * 0.8)
    }
  }
  if (a.hp < a.maxHp) hpBar(canvas, x, y, cs, a.hp / a.maxHp, 'hpAlien')
}

// ------------------------------------------------------------------ effets
const BOSS_WAVE_COLORS = ['hitFlash', 'gold', 'boss'] as const

function drawBossKillFx(canvas: SkCanvas, v: BoardView, now: number, hi: boolean): void {
  const prog = bossKillProgress(now)
  if (prog < 0) return
  const p = getPaints()
  const sh = getShapes()
  projectPoint(v, bossKill.x, bossKill.y, P)
  const cs = P.s
  const liftY = P.y - 0.45 * cs

  // 3 ondes de choc échelonnées (sol + altitude de la soucoupe)
  for (let i = 0; i < F.bossKillWaveCount; i++) {
    const wp = bossKillWaveProgress(now, i)
    if (wp < 0) continue
    const eased = 1 - (1 - wp) * (1 - wp)
    const radius = cs * F.bossKillWaveMaxRadius * (0.35 + 0.65 * eased) * (0.85 + i * 0.22)
    const cy = i === 1 ? liftY : P.y - V.standLift * cs
    const squash = i === 1 ? 0.56 : 0.48
    const color = BOSS_WAVE_COLORS[i % BOSS_WAVE_COLORS.length]
    const alpha = (1 - wp) * (i === 0 ? 0.95 : 0.85)
    canvas.save()
    canvas.translate(P.x, cy)
    canvas.scale(radius, radius * squash)
    p.stroke.setStrokeWidth((G.strokeWidth * (i === 2 ? 2.6 : 2.1)) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, color, alpha))
    if (wp < 0.28) {
      canvas.drawPath(sh.ring, setPaint(p.fill, 'hitFlash', (0.28 - wp) * 1.1))
    }
    canvas.restore()
  }

  // rayons d'explosion arcade émanant de la soucoupe (zéro allocation)
  const rayCount = hi ? F.bossKillRays : Math.max(6, Math.floor(F.bossKillRays * 0.6))
  const rayAlpha = (1 - prog) * (1 - prog)
  if (rayAlpha > 0.02) {
    const inner = cs * (0.18 + 0.55 * prog)
    const outer = cs * (0.32 + F.bossKillRayRadius * Math.sqrt(prog))
    p.stroke.setStrokeWidth(Math.max(1.5, G.strokeWidth * (1.6 - 0.8 * prog)))
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2 + prog * 0.45
      const cos = Math.cos(ang)
      const sin = Math.sin(ang) * 0.62
      const color = i % 2 === 0 ? 'gold' : 'hitFlash'
      canvas.drawLine(
        P.x + cos * inner,
        liftY + sin * inner,
        P.x + cos * outer,
        liftY + sin * outer,
        setPaint(p.stroke, color, rayAlpha * (i % 2 === 0 ? 0.9 : 0.7)),
      )
    }
  }
}

/** Faisceau warp vertical et ondes de portail à l'arrivée du Boss (visuel seul, 60 fps sans allocation). */
function drawBossSpawnFx(canvas: SkCanvas, v: BoardView, now: number, hi: boolean): void {
  const prog = bossSpawnProgress(now)
  if (prog < 0) return
  const p = getPaints()
  const sh = getShapes()
  projectPoint(v, bossSpawn.x, bossSpawn.lane + 0.5, P)
  const cs = P.s
  const liftY = P.y - 0.45 * cs

  // faisceau de téléportation vertical qui se resserre et s'efface
  if (prog < 0.72) {
    const bt = prog / 0.72
    const beamAlpha = (1 - bt) * (1 - bt)
    const beamW = cs * (0.72 - 0.46 * bt)
    fillShape(canvas, sh.unitRect, P.x - beamW / 2, 0, beamW, P.y, 'boss', 0.32 * beamAlpha)
    if (hi) {
      const coreW = beamW * 0.34
      fillShape(canvas, sh.unitRect, P.x - coreW / 2, 0, coreW, P.y, 'hitFlash', 0.48 * beamAlpha)
    }
  }

  // ondes de portail échelonnées au sol et à altitude de la soucoupe
  for (let i = 0; i < F.bossSpawnWaveCount; i++) {
    const wp = bossSpawnWaveProgress(now, i)
    if (wp < 0) continue
    const eased = 1 - (1 - wp) * (1 - wp)
    const radius = cs * F.bossSpawnWaveMaxRadius * (0.28 + 0.72 * eased) * (0.85 + i * 0.25)
    const cy = i === 1 ? liftY : P.y - V.standLift * cs
    const squash = i === 1 ? 0.56 : 0.48
    const color = i === 0 ? 'hitFlash' : 'boss'
    const alpha = (1 - wp) * 0.9
    canvas.save()
    canvas.translate(P.x, cy)
    canvas.scale(radius, radius * squash)
    p.stroke.setStrokeWidth((G.strokeWidth * 2.1) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, color, alpha))
    canvas.restore()
  }
}

/** Bordure d'alerte arcade sur le pourtour de l'écran à l'arrivée du Boss (compatible daltonien). */
function drawBossSpawnAlert(canvas: SkCanvas, v: BoardView, now: number): void {
  const a = bossSpawnBorderAlpha(now)
  if (a <= 0.005) return
  const sh = getShapes()
  const b = F.bossSpawnBorderPx
  fillShape(canvas, sh.unitRect, 0, 0, v.width, b, 'boss', a)
  fillShape(canvas, sh.unitRect, 0, v.height - b, v.width, b, 'boss', a)
  fillShape(canvas, sh.unitRect, 0, b, b, Math.max(0, v.height - b * 2), 'boss', a * 0.85)
  fillShape(canvas, sh.unitRect, v.width - b, b, b, Math.max(0, v.height - b * 2), 'boss', a * 0.85)
}

/** Ondes de choc et rayons lumineux rotatifs au centre du plateau lors de la Victoire (visuel seul, 60 fps sans allocation). */
function drawVictoryFx(canvas: SkCanvas, v: BoardView, now: number, hi: boolean): void {
  const prog = victoryProgress(now)
  if (prog < 0) return
  const p = getPaints()
  const sh = getShapes()
  projectPoint(v, victoryFx.cx, victoryFx.cy, P)
  const cs = P.s
  const cy = P.y - V.standLift * cs

  // 2 ondes de célébration échelonnées
  for (let i = 0; i < F.victoryWaveCount; i++) {
    const wp = victoryWaveProgress(now, i)
    if (wp < 0) continue
    const eased = 1 - (1 - wp) * (1 - wp)
    const radius = cs * F.victoryWaveMaxRadius * (0.22 + 0.78 * eased) * (0.85 + i * 0.22)
    const color = i === 0 ? 'accent' : 'gold'
    const alpha = (1 - wp) * 0.85
    canvas.save()
    canvas.translate(P.x, cy)
    canvas.scale(radius, radius * 0.5)
    p.stroke.setStrokeWidth((G.strokeWidth * 2.2) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, color, alpha))
    canvas.restore()
  }

  // rayons lumineux rotatifs depuis le centre du plateau
  const rayFade = prog < 0.15 ? prog / 0.15 : 1 - (prog - 0.15) / 0.85
  if (rayFade > 0.02) {
    const count = hi ? F.victoryRays : Math.ceil(F.victoryRays / 2)
    const spin = prog * 0.9
    const inner = cs * (0.25 + 0.35 * prog)
    const outer = cs * F.victoryRayRadius * (0.55 + 0.45 * prog)
    p.stroke.setStrokeWidth(G.strokeWidth * (hi ? 1.7 : 1.3))
    for (let i = 0; i < count; i++) {
      const ang = spin + (i / count) * TAU
      const cos = Math.cos(ang)
      const sin = Math.sin(ang) * 0.55
      const color = i % 2 === 0 ? 'accent' : 'gold'
      canvas.drawLine(
        P.x + cos * inner,
        cy + sin * inner,
        P.x + cos * outer,
        cy + sin * outer,
        setPaint(p.stroke, color, rayFade * 0.65),
      )
    }
  }
}

/** Cadre arcade pulsé en bord d'écran pendant la célébration de Victoire (compatible daltonien). */
function drawVictoryFrame(canvas: SkCanvas, v: BoardView, now: number): void {
  const a = victoryBorderAlpha(now)
  if (a <= 0.005) return
  const sh = getShapes()
  const b = F.victoryBorderPx
  fillShape(canvas, sh.unitRect, 0, 0, v.width, b, 'accent', a)
  fillShape(canvas, sh.unitRect, 0, v.height - b, v.width, b, 'accent', a)
  fillShape(canvas, sh.unitRect, 0, b, b, Math.max(0, v.height - b * 2), 'gold', a * 0.9)
  fillShape(canvas, sh.unitRect, v.width - b, b, b, Math.max(0, v.height - b * 2), 'gold', a * 0.9)
}

function drawFx(canvas: SkCanvas, s: GameState, v: BoardView, now: number, hi: boolean): void {
  const p = getPaints()
  const sh = getShapes()
  drawBossSpawnFx(canvas, v, now, hi)
  drawBossKillFx(canvas, v, now, hi)
  drawVictoryFx(canvas, v, now, hi)
  // ondes de choc à plat sur le sol (ellipses en perspective)
  for (const f of rings) {
    if (!f.active) continue
    const age = (now - f.start) / G.explosionDurationMs
    if (age >= 1 || age < 0) {
      f.active = false
      continue
    }
    projectPoint(v, f.x, f.y, P)
    const radius = P.s * G.explosionMaxRadius * (f.big ? 2 : 1) * (0.3 + 0.7 * age)
    canvas.save()
    canvas.translate(P.x, P.y - V.standLift * P.s)
    canvas.scale(radius, radius * 0.5)
    p.stroke.setStrokeWidth((G.strokeWidth * 2) / radius)
    canvas.drawPath(sh.ring, setPaint(p.stroke, f.color, 1 - age))
    if (age < 0.35) canvas.drawPath(sh.ring, setPaint(p.fill, 'hitFlash', (0.35 - age) * 1.4))
    canvas.restore()
  }
  // débris 3D : position au sol projetée, hauteur soustraite à l'écran, ombre au sol
  for (const q of particles) {
    if (!particleAt(q, now, pt)) continue
    projectPoint(v, pt.x, pt.y, P)
    const depth = P.s / v.frontCell
    const r = q.radius * depth * (0.4 + 0.6 * pt.alpha)
    if (pt.h < 0.6) canvas.drawCircle(P.x, P.y, r * 0.8, setPaint(p.fill, 'hpBack', 0.35 * pt.alpha))
    canvas.drawCircle(P.x, P.y - pt.h * P.s, r, setPaint(p.fill, q.color, pt.alpha))
  }
  // popups de score
  for (const q of popups) {
    const k = popupProgress(q, now)
    if (k < 0) continue
    const f = getFont(q.size)
    if (!f) continue
    projectPoint(v, q.x, q.y, P)
    const w = textWidth(f, q.size, q.text)
    const px = P.x - w / 2
    const py = P.y - (V.standLift + F.popupRise * k) * P.s
    const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
    canvas.drawText(q.text, px + 1, py + 1, setPaint(p.fill, 'hpBack', a), f)
    canvas.drawText(q.text, px, py, setPaint(p.fill, q.color, a), f)
  }
  // jauge d'appui long de recyclage au-dessus du robot maintenu
  if (s.status === 'playing' && !s.paused) {
    const prog = recycleHoldProgress(now)
    if (prog > 0 && hasHeldRobot(s)) {
      projectPoint(v, recycleHold.col + 0.5, recycleHold.lane + 0.5, P)
      const cs = P.s
      const bw = cs * F.recycleBarWidth
      const left = P.x - bw / 2
      const top = P.y - (V.standLift + F.recycleBarOffset) * cs
      fillShape(canvas, sh.unitRect, left - 1, top - 1, bw + 2, F.recycleBarHeight + 2, 'hpBack', 0.92)
      fillShape(canvas, sh.unitRect, left, top, bw * prog, F.recycleBarHeight, 'gold', 1)
      if (prog > 0.05) {
        fillShape(canvas, sh.unitRect, left + bw * prog - 2, top, 2, F.recycleBarHeight, 'hitFlash', 0.9)
      }
      const f = getFont(F.producedPopupFont)
      if (f && recycleHold.refund > 0) {
        const label = '+' + recycleHold.refund
        const tw = textWidth(f, F.producedPopupFont, label)
        const tx = P.x - tw / 2
        const ty = top - 4
        canvas.drawText(label, tx + 1, ty + 1, setPaint(p.fill, 'hpBack', 0.95), f)
        canvas.drawText(label, tx, ty, setPaint(p.fill, 'gold', 1), f)
      }
    }
  }
}

function drawBossBar(canvas: SkCanvas, s: GameState, v: BoardView, now: number, bossLabel: string | null): void {
  let boss: Alien | null = null
  for (const a of s.aliens) {
    if (a.type === 'boss') {
      boss = a
      break
    }
  }
  if (!boss) {
    const deadA = bossKillBarAlpha(now)
    if (deadA <= 0) return
    const p = getPaints()
    const sh = getShapes()
    const bw = Math.min(Math.max(v.width * F.bossBarWidthFrac, F.bossBarMinWidth), v.width * F.bossBarMaxFrac)
    const left = (v.width - bw) / 2
    const barH = F.bossBarHeight
    const labelY = F.bossBarFont + 4
    const barTop = labelY + 4
    const f = getFont(F.bossBarFont)
    if (f) {
      const title = bossLabel ?? 'RUG MOTHERSHIP'
      canvas.drawText(title, left + 1, labelY + 1, setPaint(p.fill, 'hpBack', 0.95 * deadA), f)
      canvas.drawText(title, left, labelY, setPaint(p.fill, 'gold', deadA), f)
      const pct = '0%'
      const pw = textWidth(f, F.bossBarFont, pct)
      const px = left + bw - pw
      canvas.drawText(pct, px + 1, labelY + 1, setPaint(p.fill, 'hpBack', 0.95 * deadA), f)
      canvas.drawText(pct, px, labelY, setPaint(p.fill, 'hitFlash', deadA), f)
    }
    fillShape(canvas, sh.unitRect, left - 2, barTop - 2, bw + 4, barH + 4, 'gold', deadA)
    fillShape(canvas, sh.unitRect, left - 1, barTop - 1, bw + 2, barH + 2, 'hpBack', 0.94 * deadA)
    if (deadA > 0.55) {
      fillShape(canvas, sh.unitRect, left, barTop, bw, barH, 'hitFlash', (deadA - 0.55) * 1.6)
    }
    return
  }
  updateBossBar(boss.id, boss.hp, boss.maxHp, now)
  const p = getPaints()
  const sh = getShapes()
  const bw = Math.min(Math.max(v.width * F.bossBarWidthFrac, F.bossBarMinWidth), v.width * F.bossBarMaxFrac)
  const left = (v.width - bw) / 2
  const barH = F.bossBarHeight
  const labelY = F.bossBarFont + 4
  const barTop = labelY + 4
  const fl = bossBarFlash(now)

  const f = getFont(F.bossBarFont)
  if (f) {
    const title = bossLabel ?? 'RUG MOTHERSHIP'
    canvas.drawText(title, left + 1, labelY + 1, setPaint(p.fill, 'hpBack', 0.95), f)
    canvas.drawText(title, left, labelY, setPaint(p.fill, 'boss', 1), f)
    const pct = bossBarPctText(bossHud.ratio)
    const pw = textWidth(f, F.bossBarFont, pct)
    const px = left + bw - pw
    canvas.drawText(pct, px + 1, labelY + 1, setPaint(p.fill, 'hpBack', 0.95), f)
    canvas.drawText(pct, px, labelY, setPaint(p.fill, bossHud.ratio < 0.25 ? 'hpAlien' : 'boss', 1), f)
  }

  // cadre arcade doré + fond sombre
  fillShape(canvas, sh.unitRect, left - 2, barTop - 2, bw + 4, barH + 4, 'boss', fl > 0 ? 1 : 0.85)
  fillShape(canvas, sh.unitRect, left - 1, barTop - 1, bw + 2, barH + 2, 'hpBack', 0.94)
  // traînée de dégâts blanche qui rattrape les PV restants
  if (bossHud.trail > bossHud.ratio) {
    fillShape(canvas, sh.unitRect, left, barTop, bw * bossHud.trail, barH, 'hitFlash', 0.72)
  }
  // jauge principale + reflet arcade supérieur + éclair d'impact
  const fillW = bw * bossHud.ratio
  if (fillW > 0) {
    fillShape(canvas, sh.unitRect, left, barTop, fillW, barH, 'hpAlien', 1)
    fillShape(canvas, sh.unitRect, left, barTop, fillW, 2, 'light', 0.32)
    if (fl > 0) fillShape(canvas, sh.unitRect, left, barTop, fillW, barH, 'hitFlash', fl * 0.55)
  }
  // graduations à 25 %, 50 %, 75 %
  for (let i = 1; i <= 3; i++) {
    fillShape(canvas, sh.unitRect, left + bw * (i / 4) - 0.5, barTop, 1, barH, 'hpBack', 0.55)
  }
}

function drawCombo(canvas: SkCanvas, v: BoardView, now: number): void {
  const n = currentStreak(now)
  if (n < F.comboMinShow) return
  const f = getFont(F.comboBannerFont)
  if (!f) return
  const p = getPaints()
  const age = now - streak.bannerAt
  const left = 1 - (now - streak.lastKillAt) / F.comboWindowMs
  const pop = age < F.comboPopMs ? 1 + 0.45 * (1 - age / F.comboPopMs) : 1
  const text = comboText(n)
  const w = textWidth(f, F.comboBannerFont, text)
  canvas.save()
  // à droite du soleil, dans le ciel : ne masque ni le plateau ni le soleil
  canvas.translate(v.width * 0.8, Math.max(v.horizonY - 6, F.comboBannerFont + 4))
  canvas.scale(pop, pop)
  const al = Math.min(Math.max(left * 2.2, 0), 1)
  canvas.drawText(text, -w / 2 + 2, 2, setPaint(p.fill, 'hpBack', al), f)
  canvas.drawText(text, -w / 2, 0, setPaint(p.fill, 'comboText', al), f)
  canvas.restore()
}

/** Défaite : glitch puis extinction cathodique (l'image se replie en une ligne, puis un point). */
function drawCrt(canvas: SkCanvas, v: BoardView, now: number): void {
  const t = crtProgress(now)
  if (t < 0) return
  const sh = getShapes()
  const p = getPaints()
  const w = v.width
  const h = v.height
  if (t < 0.35) {
    const tick = Math.floor(now / 45)
    for (let i = 0; i < 5; i++) {
      const y = (((i * 97 + tick * 53) % 100) / 100) * h
      const bh = 3 + ((i * 31 + tick * 17) % 9)
      const dx = (((i * 13 + tick * 7) % 11) - 5) * 3
      fillShape(canvas, sh.unitRect, dx, y, w, bh, i % 2 ? 'glitchA' : 'glitchB', 0.35)
    }
    return
  }
  const k = (t - 0.35) / 0.65
  const e = 1 - (1 - k) * (1 - k)
  const open = (h / 2) * (1 - Math.min(e * 1.25, 1))
  fillShape(canvas, sh.unitRect, 0, 0, w, h / 2 - open, 'crt', 1)
  fillShape(canvas, sh.unitRect, 0, h / 2 + open, w, h / 2 - open, 'crt', 1)
  if (e > 0.7) {
    const lw = w * Math.max(1 - (e - 0.7) / 0.3, 0.02)
    p.line.setStrokeWidth(2)
    canvas.drawLine(w / 2 - lw / 2, h / 2, w / 2 + lw / 2, h / 2, setPaint(p.line, 'crtLine', 1))
    canvas.drawCircle(w / 2, h / 2, 2.5, setPaint(p.fill, 'crtLine', 1))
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
