import { readFileSync } from 'fs';
import { join } from 'path';
import { generateLevel } from '../lib/level';
import { buildScoreMessage, parseScoreMessage, plausibleMaxScore, SCORE_CONFIG } from '../lib/score';
import { fixtureCoins } from './fixture';

const NOW = new Date('2026-12-15T09:30:00Z');

describe('score × niveau du jour réel', () => {
  test('plausibleMaxScore suit la vraie forme de generateLevel() (waves[].count + boss)', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: 1, price: 200 }, NOW);
    const kills = lvl.waves.reduce((n, w) => n + w.count, 0) + (lvl.boss ? SCORE_CONFIG.plausibility.bossKills : 0);
    const p = SCORE_CONFIG.plausibility;
    expect(plausibleMaxScore(lvl)).toBe(kills * p.killPoints + p.energyCap + p.victoryBonus + p.cockpitCap);
    expect(kills).toBeGreaterThan(0);
  });
});

describe('message partagé proxy ↔ appli', () => {
  const fields = {
    date: '2026-12-15',
    score: 1234,
    wallet: '11111111111111111111111111111111',
    nonce: '123e4567-e89b-42d3-a456-426614174000',
  };
  test('sortie exacte (vecteur de référence, identique côté appli)', () => {
    const m = buildScoreMessage(fields);
    expect(m).toBe("RETRO Defense | date:2026-12-15 | score:1234 | wallet:11111111111111111111111111111111 | nonce:123e4567-e89b-42d3-a456-426614174000");
    expect(parseScoreMessage(m)).toEqual(fields);
  });
  test('src/api/scoreMessage.ts (appli) est identique au fichier du proxy', () => {
    const proxyFile = readFileSync(join(__dirname, '../lib/score/message.ts'), 'utf8');
    const appFile = readFileSync(join(__dirname, '../../src/api/scoreMessage.ts'), 'utf8');
    expect(appFile).toBe(proxyFile);
  });
});
