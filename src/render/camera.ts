import { sizes } from '@/src/theme'
import { boardCellAt, type BoardView } from './projection'

/**
 * Caméra cinématique (PURE, testée) : zoom + recentrage autour d'un point écran, fonction du temps.
 * Jamais de rotation pendant la partie, pour que l'inverse (toucher) reste exact. La rotation n'existe
 * qu'en fin de partie (victoire), quand les appuis n'ont plus d'effet.
 */
const C = sizes.game.camera

export type CameraMove = 'wave' | 'boss' | 'victory'
export interface CameraPose {
  zoom: number
  fx: number
  fy: number
  /** Degrés (victoire uniquement). */
  rot: number
}

const move = { kind: 'wave' as CameraMove, start: -1e9, fx: 0, fy: 0, active: false }
let crtStart = -1e9

const easeOutCubic = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t)
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)

/** Lance un mouvement de caméra centré sur (fx, fy) (px écran). Le boss a priorité sur une vague. */
export function triggerCamera(kind: CameraMove, now: number, fx: number, fy: number): void {
  if (move.active && move.kind === 'victory') return
  if (move.active && move.kind === 'boss' && kind === 'wave' && now - move.start < totalMs('boss')) return
  move.kind = kind
  move.start = now
  move.fx = fx
  move.fy = fy
  move.active = true
}

function totalMs(k: CameraMove): number {
  const m = C[k]
  return m.inMs + m.holdMs + m.outMs
}

/** Pose de la caméra à l'instant now (écrit dans out). */
export function cameraAt(now: number, out: CameraPose): CameraPose {
  out.zoom = 1
  out.fx = move.fx
  out.fy = move.fy
  out.rot = 0
  if (!move.active) return out
  const m = C[move.kind]
  const t = now - move.start
  if (t < 0) return out
  let env: number
  if (t < m.inMs) env = easeOutCubic(t / m.inMs)
  else if (t < m.inMs + m.holdMs) env = 1
  else if (move.kind === 'victory') env = 1
  else if (t < m.inMs + m.holdMs + m.outMs) env = 1 - easeInOutSine((t - m.inMs - m.holdMs) / m.outMs)
  else {
    move.active = false
    return out
  }
  out.zoom = 1 + (m.zoom - 1) * env
  if (move.kind === 'victory') out.rot = C.victoryTiltDeg * env * Math.sin(t / C.victorySwayMs)
  return out
}

/** Écran (après caméra) -> écran (avant caméra). Ignore la rotation (fin de partie seulement). */
export function uncamera(p: CameraPose, x: number, y: number, out: { x: number; y: number }): void {
  const z = p.zoom > 1e-6 ? p.zoom : 1
  out.x = (x - p.fx) / z + p.fx
  out.y = (y - p.fy) / z + p.fy
}

const pose: CameraPose = { zoom: 1, fx: 0, fy: 0, rot: 0 }
const pre = { x: 0, y: 0 }
/** Case du plateau sous un appui, en tenant compte de la caméra en cours. */
export function screenToCell(v: BoardView, now: number, x: number, y: number): { lane: number; col: number } | null {
  cameraAt(now, pose)
  uncamera(pose, x, y, pre)
  return boardCellAt(v, pre.x, pre.y)
}

/** Extinction cathodique (défaite). */
export function startCrtOff(now: number): void {
  crtStart = now
}
/** 0..1 pendant l'extinction, -1 sinon (1 = écran éteint, reste éteint). */
export function crtProgress(now: number): number {
  const t = now - crtStart
  if (t < 0 || crtStart < -1e8) return -1
  return Math.min(t / C.crtMs, 1)
}

export function resetCamera(): void {
  move.active = false
  move.start = -1e9
  crtStart = -1e9
}
