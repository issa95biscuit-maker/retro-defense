import { describe, expect, it } from '@jest/globals'
import { isNewBest, parseBest } from './best'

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
})
