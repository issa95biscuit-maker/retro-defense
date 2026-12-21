import { generateLevel, hpFor, countFor, alienTypeFor } from '../lib/level';
import * as B from '../lib/balance';
import { fixtureCoins } from './fixture';

const NOW = new Date('2026-12-11T09:30:00Z');

describe('generateLevel', () => {
  test('6 vagues = 6 plus fortes baisses, tokens à faible volume ou sans donnée exclus', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: 1.2, price: 200 }, NOW);
    expect(lvl.waves.map((w) => w.token.id)).toEqual(['rugged', 'slide', 'bigdrop', 'dip', 'meh', 'tiny']);
    expect(lvl.waves.find((w) => w.token.id === 'deadcoin')).toBeUndefined();
    expect(lvl.date).toBe('2026-12-11');
    expect(lvl.bearMarket).toBe(false);
    expect(lvl.waveIntervalS).toBe(25);
  });

  test('types, PV et nombre d’aliens', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: 1, price: 200 }, NOW);
    const by = Object.fromEntries(lvl.waves.map((w) => [w.token.id, w]));
    expect(by.bigdrop.alienType).toBe('tank'); // top 30
    expect(by.bigdrop.hp).toBe(Math.round(300 * 1.4));
    expect(by.bigdrop.count).toBe(B.TANK_MAX_COUNT); // plafond des Tanks
    expect(by.rugged.alienType).toBe('volant'); // -32 % hors top 30
    expect(by.rugged.hp).toBe(Math.round(120 * Math.min(2.6, B.HP_MULT_CAP)));
    expect(by.slide.alienType).toBe('rapide');
    expect(by.slide.count).toBe(6); // 4 + round(10M/5M)
  });

  test('robots renforcés : 3 plus fortes hausses, bonus plafonné à 50 %', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: 1, price: 200 }, NOW);
    expect(lvl.robotBuffs.map((b) => [b.robot, b.token.id, b.bonusPct])).toEqual([
      ['generateur', 'moon', 50],
      ['laser', 'up', 12.35],
      ['bouclier', 'upup', 7],
    ]);
  });

  test('boss si baisse ≥ 20 %', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: 1, price: 200 }, NOW);
    expect(lvl.boss?.token.id).toBe('rugged');
    expect(lvl.boss?.hp).toBe(4000);
    const calm = fixtureCoins().filter((c) => c.id !== 'rugged');
    expect(generateLevel(calm, { change24h: 1, price: 200 }, NOW).boss).toBeNull();
  });

  test('SOL en baisse : +1 vague et intervalle -10 %', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: -3, price: 180 }, NOW);
    expect(lvl.bearMarket).toBe(true);
    expect(lvl.waves).toHaveLength(7);
    expect(lvl.waveIntervalS).toBe(22.5);
  });

  test('SOL inconnu : pas d’humeur inventée', () => {
    const lvl = generateLevel(fixtureCoins(), { change24h: null, price: null }, NOW);
    expect(lvl.bearMarket).toBe(false);
    expect(lvl.sol).toEqual({ change24h: null, price: null });
  });

  test('valeurs absentes restent null (jamais 0)', () => {
    const coins = fixtureCoins();
    coins[35] = { ...coins[35], market_cap: null };
    const lvl = generateLevel(coins, { change24h: 1, price: 1 }, NOW);
    expect(lvl.waves.find((w) => w.token.id === 'slide')!.token.marketCap).toBeNull();
  });

  test('liste vide : niveau sans vagues, sans plantage', () => {
    const lvl = generateLevel([], { change24h: 1, price: 1 }, NOW);
    expect(lvl.waves).toEqual([]);
    expect(lvl.boss).toBeNull();
    expect(lvl.dataTimestamp).toBeNull();
  });
});

describe('formules', () => {
  test('PV plafonnés à ×HP_MULT_CAP', () => expect(hpFor('rapide', -90)).toBe(100 * B.HP_MULT_CAP));
  test('nombre plafonné à MAX_COUNT', () => expect(countFor(1e9)).toBe(B.MAX_COUNT));
  test('Tanks plafonnés à TANK_MAX_COUNT (courbe de difficulté), autres types non', () => {
    expect(countFor(1e9, 'tank')).toBe(B.TANK_MAX_COUNT);
    expect(countFor(1e9, 'rapide')).toBe(B.MAX_COUNT);
    expect(countFor(1e9, 'volant')).toBe(B.MAX_COUNT);
    expect(countFor(0, 'tank')).toBe(B.BASE_COUNT);
    expect(B.TANK_MAX_COUNT).toBeLessThan(B.MAX_COUNT);
  });
  test('Tank prioritaire sur Volant', () =>
    expect(
      alienTypeFor({ id: 'x', symbol: 'X', name: 'X', image: null, change24h: -40, volume24h: 1, marketCap: 1, categoryRank: 5 }),
    ).toBe('tank'));
});
