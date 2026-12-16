import { describe, expect, it } from '@jest/globals'
import { isFirstRun, isNewBest, parseBest } from './best'

describe('meilleur score local', () => {
  it('record : strictement supérieur, ou premier score > 0', () => {
    expect(isNewBest(null, 10)).toBe(true)
    expect(isNewBest(null, 0)).toBe(false)
    expect(isNewBest(100, 100)).toBe(false)
    expect(isNewBest(100, 101)).toBe(true)
    expect(isNewBest(100, Number.NaN)).toBe(false)
  })
  it('parseBest : tolérant aux données corrompues', () => {
    expect(parseBest(null)).toEqual({ daily: null, training: null })
    expect(parseBest('pas du json')).toEqual({ daily: null, training: null })
    expect(parseBest('{"daily":420,"training":"x"}')).toEqual({ daily: 420, training: null })
    expect(parseBest('{"daily":-5}')).toEqual({ daily: null, training: null })
  })
  it('isFirstRun : vrai tant qu’aucun Entraînement terminé ni record', () => {
    expect(isFirstRun(null, null)).toBe(true)
    expect(isFirstRun(null, 'pas du json')).toBe(true)
    expect(isFirstRun('1', null)).toBe(false)
    expect(isFirstRun(null, '{"training":120}')).toBe(false)
    expect(isFirstRun(null, '{"daily":420}')).toBe(false)
  })
})
