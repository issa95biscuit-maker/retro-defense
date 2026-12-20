import { describe, expect, test } from '@jest/globals'
import {
  cockpitBeamAlpha,
  cockpitBreachVisual,
  cockpitBurstAt,
  createCockpitFx,
  recordCockpitBreach,
  recordCockpitHit,
  recordCockpitShot,
} from './cockpitFx'
import { sizes } from '@/src/theme'

const K = sizes.cockpit

describe('cockpitFx (retours visuels du Cockpit)', () => {
  test('faisceau laser actif juste après un tir puis éteint après beamMs', () => {
    const fx = createCockpitFx()
    expect(cockpitBeamAlpha(fx, 1000)).toBe(0)
    recordCockpitShot(fx, 320, 180, 1000)
    expect(cockpitBeamAlpha(fx, 1000)).toBe(1)
    expect(cockpitBeamAlpha(fx, 1000 + K.beamMs / 2)).toBeCloseTo(0.5, 5)
    expect(cockpitBeamAlpha(fx, 1000 + K.beamMs)).toBe(0)
  })

  test('éclats d’impact : anneau grandissant, popup qui monte et recyclage du pool fixe', () => {
    const fx = createCockpitFx()
    const out = { radius: 0, alpha: 0, flashAlpha: 0, popupY: 0 }
    recordCockpitHit(fx, 200, 150, '+30', 'accent', false, 500)
    expect(cockpitBurstAt(fx.bursts[0], 500, out)).toBe(true)
    expect(out.alpha).toBe(1)
    expect(out.flashAlpha).toBe(1)
    const r0 = out.radius

    expect(cockpitBurstAt(fx.bursts[0], 500 + K.burstMs / 2, out)).toBe(true)
    expect(out.radius).toBeGreaterThan(r0)
    expect(out.popupY).toBeLessThan(150)
    expect(out.flashAlpha).toBe(0)

    expect(cockpitBurstAt(fx.bursts[0], 500 + K.burstMs, out)).toBe(false)
    expect(fx.bursts[0].active).toBe(false)

    // pool fixe : plus de tirs que burstPool ne fait jamais grandir le tableau
    const len = fx.bursts.length
    for (let i = 0; i < len + 5; i++) recordCockpitHit(fx, i * 10, 100, '+30', 'accent', false, 2000 + i)
    expect(fx.bursts.length).toBe(len)
  })

  test('boss détruit : éclat plus grand et plus long qu’un drone', () => {
    const fx = createCockpitFx()
    recordCockpitHit(fx, 400, 200, 'BOSS +150', 'boss', true, 1000)
    expect(fx.bursts[0].duration).toBe(K.bossBurstMs)
    expect(fx.bursts[0].radius).toBe(K.bossBurstRadius)
    expect(fx.bursts[0].duration).toBeGreaterThan(K.burstMs)
    expect(fx.bursts[0].radius).toBeGreaterThan(K.burstRadius)
  })

  test('brèche : flash et secousse amortie puis retour exact à zéro', () => {
    const fx = createCockpitFx()
    const out = { alpha: 0, shakeX: 0, shakeY: 0 }
    expect(cockpitBreachVisual(fx, 1000, out)).toBe(false)

    recordCockpitBreach(fx, 10, 1000)
    expect(cockpitBreachVisual(fx, 1020, out)).toBe(true)
    expect(out.alpha).toBeGreaterThan(0.8)
    expect(Math.hypot(out.shakeX, out.shakeY)).toBeGreaterThan(0)

    expect(cockpitBreachVisual(fx, 1000 + K.breachMs, out)).toBe(false)
    expect(out.alpha).toBe(0)
    expect(out.shakeX).toBe(0)
    expect(out.shakeY).toBe(0)
  })
})
