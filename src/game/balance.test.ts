import { describe, expect, it } from '@jest/globals'
import { generateLevel } from '../../proxy/lib/level'
import sample from './daily-level-sample.json'
import { fromDailyLevel } from './fromDailyLevel'
import type { DailyLevel } from './level-types'
import { TRAINING_LEVEL } from './levels'
import { simulate } from './simulate'
import { crashCoins } from './sim-fixtures'

/**
 * Garde-fous d'équilibrage (simulation headless, déterministe) :
 *  - aucune défense => défaite ;
 *  - un joueur scripté correct gagne le niveau réel d'un jour, l'Entraînement, et (au moins parfois) un jour de krach avec boss ;
 *  - un joueur « basique » (sans boucliers ni économie poussée) ne gagne pas à tous les coups un jour de krach.
 * Si ce test casse après un changement de réglage (balance.ts / GAME_CONFIG), le jeu n'est plus équilibré.
 */
const real = fromDailyLevel(sample as unknown as DailyLevel)
const crashLevel = generateLevel(crashCoins(), { change24h: -4, price: 100 }, new Date('2026-12-15T10:00:00Z'))
const crash = fromDailyLevel(crashLevel)
const SEEDS = [1, 2, 3]

describe('niveau réel du jour (échantillon)', () => {
  it('sans défense : défaite', () => {
    for (const s of SEEDS) expect(simulate(real, 'none', s).status).toBe('defeat')
  })
  it('joueur basique : gagne le niveau du jour (courbe sans mur de Tanks)', () => {
    for (const s of SEEDS) expect(simulate(real, 'basic', s).status).toBe('victory')
  })
  it('joueur correct : victoire, tous les aliens éliminés', () => {
    for (const s of SEEDS) {
      const r = simulate(real, 'good', s)
      expect(r.status).toBe('victory')
      expect(r.kills).toBe(45) // 5+5+8+6+8+5+8 : Tanks plafonnés à 8 par vague
      expect(r.score).toBeGreaterThan(2500)
    }
  })
})

describe('entraînement', () => {
  it('sans défense : défaite ; joueur correct : victoire', () => {
    for (const s of SEEDS) {
      expect(simulate(TRAINING_LEVEL, 'none', s).status).toBe('defeat')
      expect(simulate(TRAINING_LEVEL, 'good', s).status).toBe('victory')
      expect(simulate(TRAINING_LEVEL, 'basic', s).status).toBe('victory')
    }
  })
})

describe('jour de krach synthétique (pire baisse -25 %, boss)', () => {
  it('a bien un boss et une première vague lourde', () => {
    expect(crashLevel.boss).not.toBeNull()
    expect(crashLevel.waves[0].token.change24h).toBe(-25)
  })
  it('sans défense : défaite', () => {
    for (const s of SEEDS) expect(simulate(crash, 'none', s).status).toBe('defeat')
  })
  it('joueur correct : gagnable (3 graines sur 3), joueur basique : pas à tous les coups', () => {
    const good = SEEDS.map((s) => simulate(crash, 'good', s).status)
    expect(good.filter((x) => x === 'victory').length).toBe(3)
    const basic = SEEDS.map((s) => simulate(crash, 'basic', s).status)
    expect(basic.filter((x) => x === 'defeat').length).toBeGreaterThanOrEqual(2)
  })
})
