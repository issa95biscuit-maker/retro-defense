import { buildScoreMessage, isUuidV4, isValidDate, parseScoreMessage, utcDate } from '../lib/score';
import { newPlayer } from './helpers';

const NONCE = '3f2b8c1e-9d4a-4b6e-8a1f-0c5d7e9a2b34';
const W = newPlayer().wallet;

describe('buildScoreMessage / parseScoreMessage', () => {
  test('builds EXACTLY the documented string', () => {
    const m = buildScoreMessage({ date: '2026-12-15', score: 1234, wallet: W, nonce: NONCE });
    expect(m).toBe(`RETRO Defense | date:2026-12-15 | score:1234 | wallet:${W} | nonce:${NONCE}`);
  });

  test('round trip, including score 0', () => {
    for (const score of [0, 1, 999, 123456789]) {
      const f = { date: '2026-02-28', score, wallet: W, nonce: NONCE };
      const m = buildScoreMessage(f);
      expect(parseScoreMessage(m)).toEqual(f);
      expect(buildScoreMessage(parseScoreMessage(m)!)).toBe(m);
    }
  });

  test('builder refuses invalid fields (no separator injection)', () => {
    const ok = { date: '2026-12-15', score: 10, wallet: W, nonce: NONCE };
    expect(() => buildScoreMessage({ ...ok, date: '15/12/2026' })).toThrow();
    expect(() => buildScoreMessage({ ...ok, date: '2026-02-30' })).toThrow();
    expect(() => buildScoreMessage({ ...ok, score: -1 })).toThrow();
    expect(() => buildScoreMessage({ ...ok, score: 1.5 })).toThrow();
    expect(() => buildScoreMessage({ ...ok, score: NaN })).toThrow();
    expect(() => buildScoreMessage({ ...ok, score: 1_000_000_000 })).toThrow();
    expect(() => buildScoreMessage({ ...ok, wallet: 'abc | nonce:x' })).toThrow();
    expect(() => buildScoreMessage({ ...ok, wallet: W + '0' })).toThrow();
    expect(() => buildScoreMessage({ ...ok, nonce: 'not-a-uuid' })).toThrow();
    expect(() => buildScoreMessage({ ...ok, nonce: NONCE.toUpperCase() })).toThrow();
  });

  test('parser is strict', () => {
    const good = buildScoreMessage({ date: '2026-12-15', score: 10, wallet: W, nonce: NONCE });
    expect(parseScoreMessage(good)).not.toBeNull();
    for (const bad of [
      good + ' ',
      ' ' + good,
      good.replace('RETRO Defense', 'RETRO defense'),
      good.replace('score:10', 'score:010'),
      good.replace('score:10', 'score:-10'),
      good.replace('score:10', 'score:1e3'),
      good.replace('score:10', 'score:10.5'),
      good.replace('date:2026-12-15', 'date:2026-13-15'),
      good.replace(NONCE, NONCE.toUpperCase()),
      good.replace(NONCE, '3f2b8c1e-9d4a-1b6e-8a1f-0c5d7e9a2b34'), // v1
      good.replace(' | nonce:', ' | extra:1 | nonce:'),
      good + '\n',
      '',
    ]) {
      expect(parseScoreMessage(bad)).toBeNull();
    }
    // @ts-expect-error runtime guard
    expect(parseScoreMessage(undefined)).toBeNull();
  });

  test('helpers', () => {
    expect(isUuidV4(NONCE)).toBe(true);
    expect(isUuidV4('3f2b8c1e-9d4a-1b6e-8a1f-0c5d7e9a2b34')).toBe(false);
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(utcDate(Date.UTC(2026, 11, 15, 23, 59, 59))).toBe('2026-12-15');
    expect(utcDate(Date.UTC(2026, 11, 16, 0, 0, 0))).toBe('2026-12-16');
  });
});
