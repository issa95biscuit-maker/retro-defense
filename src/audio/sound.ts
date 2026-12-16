import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { getSettings, subscribeSettings } from '@/src/settings'
import { MIX, type Sfx } from '@/src/audio/mix'

/**
 * Son du jeu : effets chiptune (assets/audio, générés par scripts/audio/synth.js) joués par des lecteurs en pool,
 * et une boucle musicale. Respecte les réglages Son / Musique et le mode silencieux (iOS) ; ne lève jamais.
 * Mixage : fichiers normalisés à -3 dBFS, volumes relatifs dans src/audio/mix.ts (musique sous les effets).
 */
const SOURCES: Record<Sfx, number> = {
  shoot: require('../../assets/audio/shoot.wav'),
  hit: require('../../assets/audio/hit.wav'),
  kill: require('../../assets/audio/kill.wav'),
  combo: require('../../assets/audio/combo.wav'),
  wave: require('../../assets/audio/wave.wav'),
  boss: require('../../assets/audio/boss.wav'),
  cockpit: require('../../assets/audio/cockpit.wav'),
  victory: require('../../assets/audio/victory.wav'),
  defeat: require('../../assets/audio/defeat.wav'),
  click: require('../../assets/audio/click.wav'),
  energy: require('../../assets/audio/energy.wav'),
  place: require('../../assets/audio/place.wav'),
  impact: require('../../assets/audio/impact.wav'),
}
const MUSIC_VOL = 0.32

interface Pool {
  players: AudioPlayer[]
  next: number
  last: number
}
const pools: Partial<Record<Sfx, Pool>> = {}
let music: AudioPlayer | null = null
let musicWanted = false
let ready = false

function safe(fn: () => void): void {
  try {
    fn()
  } catch {
    // audio indisponible : le jeu continue en silence
  }
}

/** À appeler une fois (layout racine). Crée les lecteurs à la demande pour un démarrage rapide. */
export function initSound(): void {
  if (ready) return
  ready = true
  void setAudioModeAsync({
    playsInSilentMode: false,
    interruptionMode: 'mixWithOthers',
    shouldPlayInBackground: false,
  }).catch(() => undefined)
  subscribeSettings((s) => {
    if (!s.music) safe(() => music?.pause())
    else if (musicWanted) startMusic()
  })
}

function pool(name: Sfx): Pool {
  let p = pools[name]
  if (!p) {
    p = { players: [], next: 0, last: -1e9 }
    for (let i = 0; i < MIX[name].pool; i++) {
      const pl = createAudioPlayer(SOURCES[name])
      pl.volume = MIX[name].vol
      p.players.push(pl)
    }
    pools[name] = p
  }
  return p
}

export function playSfx(name: Sfx): void {
  if (!getSettings().sound) return
  safe(() => {
    const now = Date.now()
    const p = pool(name)
    if (now - p.last < MIX[name].minGapMs) return
    p.last = now
    const pl = p.players[p.next]
    p.next = (p.next + 1) % p.players.length
    void pl.seekTo(0).catch(() => undefined)
    pl.play()
  })
}

/** Musique de fond (boucle) : démarre si le réglage Musique est actif. */
export function startMusic(): void {
  musicWanted = true
  if (!getSettings().music) return
  safe(() => {
    if (!music) {
      music = createAudioPlayer(require('../../assets/audio/music.wav'))
      music.loop = true
      music.volume = MUSIC_VOL
    }
    music.play()
  })
}

export function stopMusic(): void {
  musicWanted = false
  safe(() => music?.pause())
}
