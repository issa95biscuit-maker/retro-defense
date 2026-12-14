import { expect, test } from '@jest/globals'
import { buildScoreMessage, parseScoreMessage } from './scoreMessage'

// Même vecteur de référence que proxy/tests/score-level.test.ts : l'appli et le proxy doivent produire le même message.
const fields = {
  date: '2026-12-15',
  score: 1234,
  wallet: '11111111111111111111111111111111',
  nonce: '123e4567-e89b-42d3-a456-426614174000',
}

test('message signé identique à celui du proxy', () => {
  const m = buildScoreMessage(fields)
  expect(m).toBe(
    'RETRO Defense | date:2026-12-15 | score:1234 | wallet:11111111111111111111111111111111 | nonce:123e4567-e89b-42d3-a456-426614174000',
  )
  expect(parseScoreMessage(m)).toEqual(fields)
})

test('refuse les champs invalides (pas d’injection de séparateur)', () => {
  expect(() => buildScoreMessage({ ...fields, wallet: 'x | score:999999' })).toThrow()
  expect(() => buildScoreMessage({ ...fields, score: -1 })).toThrow()
  expect(() => buildScoreMessage({ ...fields, score: 1.5 })).toThrow()
  expect(() => buildScoreMessage({ ...fields, nonce: 'abc' })).toThrow()
  expect(() => buildScoreMessage({ ...fields, date: '2026-02-30' })).toThrow()
})
