import { describe, expect, it } from '@jest/globals'
import {
  apply3,
  boardCellAt,
  computeBoardView,
  invert3,
  mul3,
  projectPoint,
  unprojectPoint,
  type Mat3,
} from './projection'
import { cameraAt, resetCamera, screenToCell, triggerCamera, uncamera, type CameraPose } from './camera'
import { sizes } from '@/src/theme'

const OPTS = { topScale: 0.78, horizonFrac: 0.16, bottomPadCells: 0.22 }
const view = () => computeBoardView(668, 316, 9, 5, 0.75, OPTS)

describe('projection du plateau', () => {
  it('les coins du plateau tombent sur le trapèze', () => {
    const v = view()
    const o = { x: 0, y: 0 }
    apply3(v.m, 0, 0, o)
    expect(o.x).toBeCloseTo(v.quad[0], 6)
    expect(o.y).toBeCloseTo(v.quad[1], 6)
    apply3(v.m, v.span, v.lanes, o)
    expect(o.x).toBeCloseTo(v.quad[4], 6)
    expect(o.y).toBeCloseTo(v.quad[5], 6)
    expect(v.quad[2] - v.quad[0]).toBeCloseTo((v.quad[4] - v.quad[6]) * 0.78, 6) // fond réduit à 78 %
    expect(v.quad[5]).toBeLessThanOrEqual(316)
    expect(v.horizonY).toBeGreaterThan(0)
  })
  it('inverse exacte : aller-retour cases -> écran -> cases', () => {
    const v = view()
    const s = { x: 0, y: 0, s: 0 }
    const back = { x: 0, y: 0 }
    for (const [x, y] of [
      [0.01, 0.01],
      [4.5, 2.5],
      [8.99, 4.99],
      [9.5, 0.3],
    ]) {
      projectPoint(v, x, y, s)
      unprojectPoint(v, s.x, s.y, back)
      expect(back.x).toBeCloseTo(x, 9)
      expect(back.y).toBeCloseTo(y, 9)
    }
  })
  it('chaque centre de case est retrouvé par boardCellAt ; hors plateau = null', () => {
    const v = view()
    const s = { x: 0, y: 0, s: 0 }
    for (let lane = 0; lane < 5; lane++)
      for (let col = 0; col < 9; col++) {
        projectPoint(v, col + 0.5, lane + 0.5, s)
        expect(boardCellAt(v, s.x, s.y)).toEqual({ lane, col })
      }
    expect(boardCellAt(v, 2, 2)).toBeNull() // dans le ciel
    projectPoint(v, 9.3, 2.5, s)
    expect(boardCellAt(v, s.x, s.y)).toBeNull() // zone d'arrivée : pas de robot
    expect(boardCellAt(v, Number.NaN, 10)).toBeNull()
  })
  it('profondeur : les couloirs du fond sont plus petits', () => {
    const v = view()
    const back = { x: 0, y: 0, s: 0 }
    const front = { x: 0, y: 0, s: 0 }
    projectPoint(v, 4, 0.5, back)
    projectPoint(v, 4, 4.5, front)
    expect(back.s).toBeLessThan(front.s)
    expect(back.y).toBeLessThan(front.y)
    expect(front.s).toBeLessThanOrEqual(v.frontCell + 1e-9)
  })
  it('vue de dessus (topScale 1) = affine, sans perspective', () => {
    const v = computeBoardView(500, 300, 9, 5, 0.75, { topScale: 1, horizonFrac: 0, bottomPadCells: 0 })
    expect(v.m[6]).toBeCloseTo(0, 12)
    expect(v.m[7]).toBeCloseTo(0, 12)
  })
  it('inverse 3×3 : M × M⁻¹ = I ; taille nulle sans plantage', () => {
    const m: Mat3 = [2, 0.3, 5, 0.1, 1.5, -2, 0.001, 0.002, 1]
    const id = mul3(m, invert3(m))
    id.forEach((x, i) => expect(x).toBeCloseTo([1, 0, 0, 0, 1, 0, 0, 0, 1][i], 9))
    const z = computeBoardView(0, 0, 9, 5, 0.75, OPTS)
    expect(boardCellAt(z, 1, 1)).toBeNull()
  })
})

describe('caméra et toucher', () => {
  it('le toucher reste exact pendant un zoom de caméra', () => {
    resetCamera()
    const v = view()
    triggerCamera('boss', 1000, 600, 150)
    const t = 1000 + sizes.game.camera.boss.inMs + 10 // zoom maximal
    const pose: CameraPose = { zoom: 1, fx: 0, fy: 0, rot: 0 }
    cameraAt(t, pose)
    expect(pose.zoom).toBeCloseTo(sizes.game.camera.boss.zoom, 6)
    const s = { x: 0, y: 0, s: 0 }
    projectPoint(v, 6.5, 1.5, s)
    // position affichée après caméra
    const shownX = (s.x - pose.fx) * pose.zoom + pose.fx
    const shownY = (s.y - pose.fy) * pose.zoom + pose.fy
    expect(screenToCell(v, t, shownX, shownY)).toEqual({ lane: 1, col: 6 })
    const back = { x: 0, y: 0 }
    uncamera(pose, shownX, shownY, back)
    expect(back.x).toBeCloseTo(s.x, 9)
  })
  it('la caméra revient au repos ; la vague ne coupe pas le boss', () => {
    resetCamera()
    const pose: CameraPose = { zoom: 1, fx: 0, fy: 0, rot: 0 }
    triggerCamera('boss', 0, 10, 10)
    triggerCamera('wave', 100, 50, 50)
    expect(cameraAt(100, pose).fx).toBe(10)
    const end = sizes.game.camera.boss.inMs + sizes.game.camera.boss.holdMs + sizes.game.camera.boss.outMs
    expect(cameraAt(end + 1, pose).zoom).toBe(1)
    expect(pose.rot).toBe(0)
  })
})
