import { describe, expect, test } from '@jest/globals'
import {
  cockpitBeamAlpha,
  cockpitBossFlashAlpha,
  cockpitBreachVisual,
  cockpitBurstAt,
  cockpitCannonRecoil,
  cockpitThreatIntensity,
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

  test('recul des canons jumeaux : maximal au tir puis amorti jusqu’à zéro', () => {
    const fx = createCockpitFx()
    expect(cockpitCannonRecoil(fx, 1000)).toBe(0)
    recordCockpitShot(fx, 320, 180, 1000)
    expect(cockpitCannonRecoil(fx, 1000)).toBeCloseTo(K.cannonRecoilPx, 5)
    const mid = cockpitCannonRecoil(fx, 1000 + K.beamMs / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(K.cannonRecoilPx)
    expect(cockpitCannonRecoil(fx, 1000 + K.beamMs)).toBe(0)
  })

  test('alerte de proximité : nulle au loin puis croissante quand z approche 0', () => {
    expect(cockpitThreatIntensity(K.dangerZ)).toBe(0)
    expect(cockpitThreatIntensity(0.8)).toBe(0)
    expect(cockpitThreatIntensity(-0.01)).toBe(0)
    const far = cockpitThreatIntensity(K.dangerZ * 0.75)
    const near = cockpitThreatIntensity(K.dangerZ * 0.25)
    expect(far).toBeGreaterThan(0)
    expect(near).toBeGreaterThan(far)
    expect(cockpitThreatIntensity(0)).toBeCloseTo(1, 5)
  })

  test('éclats d’impact : anneau grandissant, popup qui monte et recyclage du pool fixe', () => {
    const fx = createCockpitFx()
    const out = { radius: 0, alpha: 0, flashAlpha: 0, popupY: 0 }
    recordCockpitHit(fx, 200, 150, '+30', 'accent', false, 500)
    expect(fx.bursts[0].big).toBe(false)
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

  test('boss détruit : éclat plus grand, indicateur big et flash amorti', () => {
    const fx = createCockpitFx()
    recordCockpitHit(fx, 200, 150, '+30', 'accent', false, 500)
    expect(cockpitBossFlashAlpha(fx, 500)).toBe(0)

    recordCockpitHit(fx, 400, 200, 'BOSS +150', 'boss', true, 1000)
    expect(fx.bursts[1].big).toBe(true)
    expect(fx.bursts[1].duration).toBe(K.bossBurstMs)
    expect(fx.bursts[1].radius).toBe(K.bossBurstRadius)
    expect(fx.bursts[1].duration).toBeGreaterThan(K.burstMs)
    expect(fx.bursts[1].radius).toBeGreaterThan(K.burstRadius)
    expect(cockpitBossFlashAlpha(fx, 1000)).toBeCloseTo(K.bossKillFlashAlpha, 5)
    expect(cockpitBossFlashAlpha(fx, 1000 + K.bossKillFlashMs / 2)).toBeGreaterThan(0)
    expect(cockpitBossFlashAlpha(fx, 1000 + K.bossKillFlashMs)).toBe(0)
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
