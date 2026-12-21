#!/usr/bin/env node
/**
 * Synthétiseur chiptune de RETRO Defense (aucune dépendance) : génère les effets sonores et la boucle musicale
 * dans assets/audio (WAV mono 16 bits, 22 050 Hz). Sons 100 % originaux, calculés ici.
 *
 *   node scripts/audio/synth.js
 *
 * Mixage (voir docs/DIRECTION_ARTISTIQUE.md) : chaque fichier est normalisé à une crête de -3 dBFS (0,708)
 * pour éviter tout écrêtage ; les volumes relatifs sont appliqués à la lecture (src/audio/sound.ts).
 * La musique (36 s, 120 BPM, 18 mesures) boucle sans clic : toutes les notes se terminent dans la boucle.
 */
'use strict'
const fs = require('fs')
const path = require('path')

const RATE = 22050
const OUT = path.join(__dirname, '..', '..', 'assets', 'audio')
const PEAK = 0.708 // -3 dBFS

// ---------------------------------------------------------------- générateurs
let seed = 0x1234567
function noise() {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
  return (seed / 4294967296) * 2 - 1
}
const square = (ph, duty = 0.5) => (ph % 1 < duty ? 1 : -1)
const tri = (ph) => 1 - 4 * Math.abs((ph % 1) - 0.5)
const saw = (ph) => 2 * (ph % 1) - 1
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12)

/** Enveloppe ADSR simple (secondes). */
function env(t, dur, a = 0.004, r = 0.04) {
  if (t < 0 || t > dur) return 0
  if (t < a) return t / a
  if (t > dur - r) return Math.max((dur - t) / r, 0)
  return 1
}

/** Ajoute une note dans buf. f(t) = fréquence (Hz) en fonction du temps relatif. */
function tone(buf, start, dur, freq, vol, wave = 'square', opts = {}) {
  const s0 = Math.floor(start * RATE)
  const n = Math.floor(dur * RATE)
  let ph = 0
  for (let i = 0; i < n && s0 + i < buf.length; i++) {
    const t = i / RATE
    const f = typeof freq === 'function' ? freq(t) : freq
    ph += f / RATE
    let v
    if (wave === 'square') v = square(ph, opts.duty ?? 0.5)
    else if (wave === 'tri') v = tri(ph)
    else if (wave === 'saw') v = saw(ph)
    else if (wave === 'sine') v = Math.sin(ph * Math.PI * 2)
    else v = noise()
    const decay = opts.decay ? Math.exp(-t / opts.decay) : 1
    buf[s0 + i] += v * vol * env(t, dur, opts.a, opts.r) * decay
  }
}

/** Bruit filtré passe-bas (une pôle). */
function noiseHit(buf, start, dur, vol, cutoff = 0.3, decay = 0.05) {
  const s0 = Math.floor(start * RATE)
  const n = Math.floor(dur * RATE)
  let y = 0
  for (let i = 0; i < n && s0 + i < buf.length; i++) {
    const t = i / RATE
    y += cutoff * (noise() - y)
    buf[s0 + i] += y * vol * Math.exp(-t / decay) * env(t, dur, 0.001, 0.01)
  }
}

function kick(buf, start, vol) {
  tone(buf, start, 0.16, (t) => 150 * Math.exp(-t * 30) + 45, vol, 'sine', { decay: 0.07, r: 0.02 })
}

// ---------------------------------------------------------------- écriture
function normalize(buf, peak = PEAK) {
  let m = 0
  for (const v of buf) m = Math.max(m, Math.abs(v))
  const k = m > 0 ? peak / m : 1
  for (let i = 0; i < buf.length; i++) buf[i] *= k
  // fondu de 2 ms aux extrémités (aucun clic)
  const f = Math.floor(RATE * 0.002)
  for (let i = 0; i < f && i < buf.length; i++) {
    buf[i] *= i / f
    buf[buf.length - 1 - i] *= i / f
  }
  return buf
}

function writeWav(name, buf) {
  const data = Buffer.alloc(buf.length * 2)
  for (let i = 0; i < buf.length; i++) {
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(buf[i] * 32767))), i * 2)
  }
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20) // PCM
  h.writeUInt16LE(1, 22) // mono
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(data.length, 40)
  fs.writeFileSync(path.join(OUT, name + '.wav'), Buffer.concat([h, data]))
  return 44 + data.length
}

const sfx = {
  shoot(b) {
    tone(b, 0, 0.09, (t) => 1400 - t * 9000, 0.6, 'square', { duty: 0.25, r: 0.03 })
  },
  hit(b) {
    noiseHit(b, 0, 0.08, 0.9, 0.5, 0.025)
    tone(b, 0, 0.05, 220, 0.4, 'square')
  },
  kill(b) {
    noiseHit(b, 0, 0.22, 0.8, 0.35, 0.07)
    tone(b, 0, 0.16, (t) => 900 * Math.exp(-t * 12) + 80, 0.5, 'square', { duty: 0.5 })
  },
  combo(b) {
    ;[76, 79, 84].forEach((n, i) => tone(b, i * 0.06, 0.09, midi(n), 0.5, 'square', { duty: 0.25 }))
  },
  wave(b) {
    tone(b, 0, 0.18, midi(69), 0.5, 'square', { duty: 0.5 })
    tone(b, 0.2, 0.32, midi(76), 0.5, 'square', { duty: 0.5 })
    tone(b, 0.2, 0.32, midi(64), 0.25, 'tri')
  },
  boss(b) {
    tone(b, 0, 1.2, (t) => 70 + 20 * Math.sin(t * 18) - t * 15, 0.7, 'saw', { a: 0.05, r: 0.3 })
    tone(b, 0, 1.2, (t) => 140 + 40 * Math.sin(t * 18), 0.25, 'square', { a: 0.05, r: 0.3, duty: 0.3 })
    noiseHit(b, 0, 0.5, 0.4, 0.1, 0.3)
  },
  cockpit(b) {
    tone(b, 0, 0.42, (t) => 200 + t * 2400, 0.5, 'square', { duty: 0.125, r: 0.08 })
  },
  victory(b) {
    ;[72, 76, 79, 84].forEach((n, i) => tone(b, i * 0.12, 0.14, midi(n), 0.5, 'square', { duty: 0.5 }))
    tone(b, 0.5, 0.7, midi(84), 0.5, 'square', { duty: 0.25, r: 0.3 })
    tone(b, 0.5, 0.7, midi(76), 0.3, 'tri', { r: 0.3 })
    tone(b, 0.5, 0.7, midi(48), 0.4, 'tri', { r: 0.3 })
  },
  defeat(b) {
    ;[67, 63, 60, 55].forEach((n, i) => tone(b, i * 0.18, 0.2, midi(n), 0.5, 'square', { duty: 0.5 }))
    tone(b, 0.72, 0.45, (t) => midi(48) - t * 40, 0.5, 'tri', { r: 0.3 })
  },
  click(b) {
    tone(b, 0, 0.025, 1800, 0.5, 'square', { duty: 0.25, a: 0.001, r: 0.01 })
  },
  // tintement doux du générateur (+25 ⚡) : deux notes aiguës montantes (mi 6 → la 6), sans bruit
  // (n'utilise pas noise() : les autres fichiers et la musique restent identiques octet pour octet)
  energy(b) {
    tone(b, 0, 0.06, midi(88), 0.45, 'tri', { a: 0.002, r: 0.03 })
    tone(b, 0.05, 0.09, midi(93), 0.5, 'tri', { a: 0.002, r: 0.06 })
    tone(b, 0.05, 0.09, midi(105), 0.08, 'sine', { a: 0.002, r: 0.06 })
  },
  // pose d'un robot : « clonk » mécanique grave (chute de hauteur) puis petit bip de confirmation,
  // distinct du « click » d'interface ; sans bruit (n'utilise pas noise() : autres fichiers inchangés)
  place(b) {
    tone(b, 0, 0.07, (t) => 260 * Math.exp(-t * 25) + 90, 0.7, 'square', { duty: 0.5, a: 0.001, r: 0.03 })
    tone(b, 0, 0.06, (t) => 130 * Math.exp(-t * 20) + 50, 0.5, 'tri', { a: 0.001, r: 0.03 })
    tone(b, 0.06, 0.05, midi(79), 0.3, 'square', { duty: 0.25, a: 0.002, r: 0.03 })
  },
  // impact du laser sur un alien qui survit (chaque quart de vie perdu) : « tic » métallique très court,
  // pitch descendant ; sans bruit (n'utilise pas noise() : autres fichiers inchangés)
  impact(b) {
    tone(b, 0, 0.035, (t) => 1100 * Math.exp(-t * 40) + 300, 0.6, 'square', { duty: 0.125, a: 0.001, r: 0.02 })
    tone(b, 0, 0.03, (t) => 520 * Math.exp(-t * 30) + 160, 0.35, 'tri', { a: 0.001, r: 0.02 })
  },
}
const SFX_LEN = {
  shoot: 0.1,
  hit: 0.09,
  kill: 0.24,
  combo: 0.22,
  wave: 0.55,
  boss: 1.25,
  cockpit: 0.45,
  victory: 1.25,
  defeat: 1.2,
  click: 0.03,
  energy: 0.15,
  place: 0.12,
  impact: 0.045,
}

/** Boucle musicale : la mineur, 120 BPM, Am F C G × 4 + Am E (18 mesures = 36 s). */
function music() {
  const bpm = 120
  const beat = 60 / bpm
  const bars = 18
  const len = Math.round(bars * 4 * beat * RATE)
  const b = new Float64Array(len)
  const prog = [57, 53, 48, 55, 57, 53, 48, 55, 57, 53, 48, 55, 57, 53, 48, 55, 57, 52] // basse (midi)
  const minor = [0, 3, 7, 12]
  const major = [0, 4, 7, 12]
  const isMajor = (root) => root === 53 || root === 48 || root === 55 || root === 52
  const lead = [69, 72, 76, 74, 72, 69, 67, 69, 72, 74, 76, 79, 76, 74, 72, 71]
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat
    const root = prog[bar]
    // basse en croches
    for (let i = 0; i < 8; i++) tone(b, t0 + i * beat * 0.5, beat * 0.45, midi(root - 12), 0.32, 'tri', { r: 0.03 })
    // arpège en doubles croches (pulse 25 %)
    const iv = isMajor(root) ? major : minor
    for (let i = 0; i < 16; i++) {
      tone(b, t0 + i * beat * 0.25, beat * 0.22, midi(root + 12 + iv[i % 4]), 0.1, 'square', { duty: 0.25, r: 0.02 })
    }
    // batterie : kick sur 1 et 3, charleston sur les croches, caisse claire sur 2 et 4
    for (let i = 0; i < 4; i++) {
      if (i % 2 === 0) kick(b, t0 + i * beat, 0.5)
      else noiseHit(b, t0 + i * beat, 0.12, 0.28, 0.6, 0.05)
    }
    for (let i = 0; i < 8; i++) noiseHit(b, t0 + i * beat * 0.5 + 0.0001, 0.03, 0.08, 0.95, 0.01)
    // mélodie sur les mesures 5 à 16
    if (bar >= 4 && bar < 16) {
      for (let i = 0; i < 4; i++) {
        const n = lead[((bar - 4) * 4 + i) % lead.length]
        tone(b, t0 + i * beat, beat * 0.9, midi(n), 0.16, 'square', { duty: 0.5, r: 0.08 })
      }
    }
  }
  return b
}

fs.mkdirSync(OUT, { recursive: true })
let total = 0
for (const [name, fn] of Object.entries(sfx)) {
  const buf = new Float64Array(Math.round(SFX_LEN[name] * RATE))
  fn(buf)
  total += writeWav(name, normalize(buf))
}
const m = music()
// fondu de bord désactivé pour la musique : la boucle doit être continue ; on normalise sans fondu
let peak = 0
for (const v of m) peak = Math.max(peak, Math.abs(v))
for (let i = 0; i < m.length; i++) m[i] *= PEAK / peak
total += writeWav('music', m)
console.log('assets/audio : ' + (Object.keys(sfx).length + 1) + ' fichiers, ' + Math.round(total / 1024) + ' Ko')
