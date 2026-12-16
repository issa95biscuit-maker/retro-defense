import { GameConfig } from './types'

/**
 * ALL tunable numbers of the engine live here (it will later move to theme.ts / proxy balance.ts).
 * No magic numbers in engine.ts.
 *
 * Alien speed units: `speed` is a raw number (Fast 1.6, Tank 0.7, Flyer 1.2, as in the brief).
 * Real speed (cells per second) = speed * speedScale. With speedScale 0.15:
 *   Fast 0.24 cells/s (~40 s to cross the 9 columns), Flyer 0.18 cells/s (~53 s),
 *   Tank 0.105 cells/s (~91 s), Boss 0.075 cells/s (~127 s).
 */
export const GAME_CONFIG: GameConfig = {
  grid: { lanes: 5, cols: 9 },
  tickRate: 60,
  speedOptions: [1, 2],
  epsilon: 1e-6,

  energy: { start: 50, amount: 25, intervalSec: 8 },

  robots: {
    generator: { cost: 50, hp: 100, cooldownSec: 5, energyAmount: 25, intervalSec: 6 },
    laser: { cost: 100, hp: 120, cooldownSec: 5, damagePerSec: 20 },
    shield: { cost: 75, hp: 600, cooldownSec: 5 },
  },
  recycleRefundRatio: 0.5,

  aliens: {
    fast: { baseHp: 100, speed: 1.6, chewDps: 10, hopsFirstShield: false },
    tank: { baseHp: 300, speed: 0.7, chewDps: 25, hopsFirstShield: false },
    flyer: { baseHp: 120, speed: 1.2, chewDps: 12, hopsFirstShield: true },
    // Rug Mothership: big HP, slow, heavy chewing.
    boss: { baseHp: 4000, speed: 0.5, chewDps: 80, hopsFirstShield: false },
  },
  speedScale: 0.15,
  contactDistance: 0.5,
  spawnOffset: 0.5,

  waves: {
    defaultIntervalSec: 25,
    firstWaveDelaySec: 20,
    spawnSpreadFraction: 0.6,
    bossSpawnDelaySec: 8,
    maxBonusPct: 50,
    maxCountPerGroup: 50,
    // Courbe de difficulté : au plus 8 Tanks par vague (évite le mur de 10 Tanks à 600 PV d'un jour de krach).
    maxTanksPerGroup: 8,
    maxHpPerAlien: 100000,
  },

  laserRequiresAlienOnGrid: true,

  score: { killPoints: 10, victoryBonus: 500 },
}
