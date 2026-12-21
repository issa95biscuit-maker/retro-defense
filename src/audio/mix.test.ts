import { describe, expect, it } from '@jest/globals'
import * as fs from 'fs'
import * as path from 'path'
import { MIX, type Sfx } from './mix'

const AUDIO = path.join(__dirname, '..', '..', 'assets', 'audio')

/** Durée (s) et crête (0..1) d'un WAV PCM mono 16 bits écrit par scripts/audio/synth.js. */
function wavInfo(name: string): { seconds: number; peak: number } {
  const buf = fs.readFileSync(path.join(AUDIO, name + '.wav'))
  expect(buf.toString('ascii', 0, 4)).toBe('RIFF')
  expect(buf.toString('ascii', 8, 12)).toBe('WAVE')
  const rate = buf.readUInt32LE(24)
  const samples = buf.readUInt32LE(40) / 2
  let peak = 0
  for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(buf.readInt16LE(44 + i * 2)) / 32767)
  return { seconds: samples / rate, peak }
}

describe('mixage des effets sonores', () => {
  const names = Object.keys(MIX) as Sfx[]

  it('chaque effet a son fichier WAV et des réglages valides', () => {
    for (const n of names) {
      const { seconds, peak } = wavInfo(n)
      expect(seconds).toBeGreaterThan(0)
      expect(peak).toBeLessThanOrEqual(0.71) // normalisé à -3 dBFS, aucun écrêtage
      expect(MIX[n].vol).toBeGreaterThan(0)
      expect(MIX[n].vol).toBeLessThanOrEqual(1)
      expect(MIX[n].pool).toBeGreaterThanOrEqual(1)
      expect(MIX[n].minGapMs).toBeGreaterThan(0)
    }
  })

  it('chaque effet est généré par le synthétiseur', () => {
    const synth = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'audio', 'synth.js'), 'utf8')
    for (const n of names) expect(synth).toMatch(new RegExp('\\n  ' + n + '\\(b\\) \\{'))
  })

  it('le tintement du générateur reste court, discret et espacé', () => {
    const { seconds } = wavInfo('energy')
    expect(seconds).toBeLessThan(0.2)
    expect(MIX.energy.vol).toBeLessThan(MIX.shoot.vol)
    expect(MIX.energy.vol).toBeLessThan(MIX.kill.vol)
    // plusieurs générateurs qui produisent au même tick ne font qu'un seul tintement
    expect(MIX.energy.minGapMs).toBeGreaterThanOrEqual(200)
  })
  it("la pose d'un robot a son propre son, court et distinct du click d'interface", () => {
    const place = fs.readFileSync(path.join(AUDIO, 'place.wav'))
    const click = fs.readFileSync(path.join(AUDIO, 'click.wav'))
    expect(place.toString('base64')).not.toBe(click.toString('base64'))
    const { seconds } = wavInfo('place')
    expect(seconds).toBeGreaterThan(wavInfo('click').seconds)
    expect(seconds).toBeLessThan(0.2)
    // reste sous les éliminations et les annonces, une pose = un son
    expect(MIX.place.vol).toBeLessThan(MIX.kill.vol)
    expect(MIX.place.minGapMs).toBeLessThanOrEqual(100)
  })

  it('la pose (événement placed) joue « place » et non plus « click »', () => {
    const game = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'game.tsx'), 'utf8')
    const placed = game.slice(game.indexOf("case 'placed':"), game.indexOf("case 'recycled':"))
    expect(placed).toContain("playSfx('place')")
    expect(placed).not.toContain("playSfx('click')")
  })
  it("l'impact du laser (alien touché sans être tué) reste très court, discret et limité à ~1 / 120 ms", () => {
    const { seconds } = wavInfo('impact')
    expect(seconds).toBeLessThan(0.06)
    expect(MIX.impact.vol).toBeLessThan(MIX.shoot.vol)
    expect(MIX.impact.vol).toBeLessThan(MIX.kill.vol)
    expect(MIX.impact.minGapMs).toBeGreaterThanOrEqual(120)
    const loop = fs.readFileSync(path.join(__dirname, '..', 'game', 'loop.ts'), 'utf8')
    const hook = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'use-game-loop.ts'), 'utf8')
    expect(loop).toContain('if (newAlienDamageSteps(s, damageSteps) > 0) deps.onImpact()')
    expect(hook).toContain("onImpact: () => playSfx('impact')")
  })
})
