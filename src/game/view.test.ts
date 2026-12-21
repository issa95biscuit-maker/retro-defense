import { describe, expect, it } from '@jest/globals'
import { addAlien, computeScore, createGame, placeRobot, stepTicks } from './engine'
import { GAME_CONFIG } from './config'
import { TRAINING_LEVEL } from './levels'
import type { DailyLevel, TokenInfo } from './level-types'
import {
  actionFailureText,
  tokenText,
  boardA11yLabel,
  breakdownRatio,
  buildShareText,
  recordSummary,
  resultRank,
  podiumBadge,
  podiumOrder,
  leaderboardMySummary,
  leaderboardScoreRatio,
  leaderboardStats,
  cockpitAvailable,
  dateSeed,
  defeatTip,
  EMPTY_LABELS,
  laserTarget,
  levelLabels,
  needsPlacementHint,
  newAlienDamageSteps,
  newLaserLocks,
  placementHint,
  scoreBreakdown,
  speedButtonLabel,
  speedButtonPulse,
  tokenLabel,
  waveCountLabel,
  alienNameFr,
  alienShapeSymbol,
  dailyThreatBadge,
  formatBestScore,
  robotBuffView,
} from './view'
import { QUIET, EMPTY_LEVEL } from './test-helpers'

const tok = (symbol: string, change24h: number | null): TokenInfo => ({
  id: symbol.toLowerCase(),
  symbol,
  name: symbol,
  image: null,
  change24h,
  volume24h: null,
  marketCap: null,
  categoryRank: 1,
})

const daily: DailyLevel = {
  available: true,
  stale: false,
  date: '2026-12-15',
  dataTimestamp: null,
  generatedAt: '2026-12-15T00:00:00Z',
  sol: { change24h: -3, price: null },
  bearMarket: true,
  waveIntervalS: 22.5,
  waves: [
    { index: 0, token: tok('bonk', -25.5), alienType: 'volant', hp: 200, count: 5 },
    { index: 1, token: tok('JUP', null), alienType: 'tank', hp: 400, count: 4 },
  ],
  robotBuffs: [
    { robot: 'generateur', token: tok('RAY', 12.345), bonusPct: 12.345 },
    { robot: 'bouclier', token: tok('ORCA', 3), bonusPct: 3 },
  ],
  boss: { token: tok('bonk', -25.5), hp: 4000 },
  attribution: { text: 'Data by CoinGecko', url: 'https://www.coingecko.com' },
  disclaimer: '',
}

describe('tokenLabel / levelLabels', () => {
  it('formats symbol and pct, n/d when unknown (never 0)', () => {
    expect(tokenLabel(tok('bonk', -25.5))).toEqual({ symbol: 'BONK', pct: '-25.50 %', down: true })
    expect(tokenLabel(tok('jup', null))).toEqual({ symbol: 'JUP', pct: 'n/d', down: null })
    expect(tokenLabel(tok('', 2))?.symbol).toBe('n/d')
    expect(tokenLabel(null)).toBeNull()
  })
  it('maps waves, robot buffs and boss', () => {
    const l = levelLabels(daily)
    expect(l.waves.map((w) => w?.symbol)).toEqual(['BONK', 'JUP'])
    expect(l.waves[1]?.pct).toBe('n/d')
    expect(l.robots.generator).toEqual({ symbol: 'RAY', pct: '+12.35 %', down: false })
    expect(l.robots.laser).toBeNull()
    expect(l.robots.shield?.symbol).toBe('ORCA')
    expect(l.boss?.symbol).toBe('BONK')
  })
  it('training => empty labels', () => {
    expect(levelLabels(null)).toBe(EMPTY_LABELS)
  })
})

describe('dateSeed', () => {
  it('is deterministic uint32 and differs by date', () => {
    const a = dateSeed('2026-12-15')
    expect(a).toBe(dateSeed('2026-12-15'))
    expect(a).not.toBe(dateSeed('2026-12-16'))
    expect(Number.isInteger(a) && a >= 0 && a < 2 ** 32).toBe(true)
    expect(dateSeed(null)).toBe(dateSeed('training'))
  })
})

describe('scoreBreakdown', () => {
  it('kills x10 + energy + 500 victory + cockpit', () => {
    expect(scoreBreakdown({ kills: 12, energy: 75, victory: true, cockpitPoints: 240 })).toEqual({
      kills: 12,
      killPoints: 120,
      energy: 75,
      victory: true,
      victoryPoints: 500,
      cockpitPoints: 240,
      total: 935,
    })
    expect(scoreBreakdown({ kills: 3, energy: 10, victory: false, cockpitPoints: 0 }).total).toBe(40)
  })
  it('ignores NaN / negative', () => {
    expect(scoreBreakdown({ kills: NaN, energy: -5, victory: false, cockpitPoints: Infinity }).total).toBe(0)
  })
  it('matches computeScore of the engine', () => {
    let s = createGame(TRAINING_LEVEL, 3)
    s = stepTicks(s, 60 * 30).state
    const b = scoreBreakdown({
      kills: s.kills,
      energy: s.energy,
      victory: s.status === 'victory',
      cockpitPoints: s.cockpitPoints,
    })
    expect(b.total).toBe(computeScore(s))
  })
})

describe('laserTarget', () => {
  it('targets the nearest alien ahead, same lane, on grid', () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    s = { ...s, energy: 1000 }
    s = placeRobot(s, 'laser', 2, 1, QUIET).state
    s = addAlien(s, { type: 'fast', lane: 2, x: 6 }, QUIET)
    s = addAlien(s, { type: 'fast', lane: 2, x: 4 }, QUIET)
    s = addAlien(s, { type: 'fast', lane: 2, x: 0.5 }, QUIET) // behind the laser
    s = addAlien(s, { type: 'fast', lane: 1, x: 3 }, QUIET) // other lane
    s = addAlien(s, { type: 'fast', lane: 2, x: 9.5 }, QUIET) // off grid
    const laser = s.robots[0]
    expect(laserTarget(s, laser, QUIET)?.x).toBe(4)
  })
  it('null for non-laser robots or no target', () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    s = placeRobot(s, 'generator', 0, 0, QUIET).state
    expect(laserTarget(s, s.robots[0], QUIET)).toBeNull()
  })
})

describe('cockpitAvailable', () => {
  it('unlocks at wave 2, once, while playing', () => {
    let s = createGame(TRAINING_LEVEL, 1)
    expect(cockpitAvailable(s, false)).toBe(false)
    const ticksToWave2 = Math.round((GAME_CONFIG.waves.firstWaveDelaySec + 25) * 60)
    s = stepTicks(s, ticksToWave2).state
    expect(s.wavesStarted).toBeGreaterThanOrEqual(2)
    expect(cockpitAvailable(s, false)).toBe(s.status === 'playing')
    expect(cockpitAvailable(s, true)).toBe(false)
  })
  it('unlocks when the boss is on the field', () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    s = addAlien(s, { type: 'boss', lane: 2 }, QUIET)
    expect(cockpitAvailable(s, false)).toBe(true)
  })
})

describe('actionFailureText', () => {
  it('has a French message for each reason', () => {
    expect(actionFailureText('energy')).toBe('Énergie insuffisante')
    expect(actionFailureText(null)).toBe('Action impossible')
  })
})

describe('buildShareText', () => {
  it('daily: score, date, top token, Data by CoinGecko', () => {
    const t = buildShareText({ mode: 'daily', date: '2026-12-15', score: 935, kills: 12, victory: true, daily })
    expect(t).toContain('2026-12-15')
    expect(t).toContain('935 points')
    expect(t).toContain('BONK -25.50 %')
    expect(t).toContain('RAY +12.35 %')
    expect(t).toContain('Data by CoinGecko')
  })
  it('record personnel mentionné seulement si demandé', () => {
    const base = { mode: 'daily' as const, date: '2026-12-15', score: 935, kills: 12, victory: true, daily }
    expect(buildShareText({ ...base, record: true })).toContain('Nouveau record personnel')
    expect(buildShareText(base)).not.toContain('record')
  })
  it('training: no token, still attribution', () => {
    const t = buildShareText({ mode: 'training', date: null, score: 40, kills: 3, victory: false, daily: null })
    expect(t).toContain('entraînement')
    expect(t).not.toContain('Token du jour')
    expect(t).toContain('Data by CoinGecko')
  })
})

describe('aide de placement (premier lancement)', () => {
  it('est visible tant qu’aucun robot n’est posé, puis disparaît', () => {
    const s = createGame(TRAINING_LEVEL, 1)
    expect(needsPlacementHint(s)).toBe(true)
    const placed = placeRobot(s, 'generator', 2, 0)
    expect(placed.ok).toBe(true)
    expect(needsPlacementHint(placed.state)).toBe(false)
  })
  it('est masquée en pause et en fin de partie', () => {
    const s = createGame(TRAINING_LEVEL, 1)
    expect(needsPlacementHint({ ...s, paused: true })).toBe(false)
    expect(needsPlacementHint({ ...s, status: 'defeat' })).toBe(false)
  })
  it('donne une phrase par robot', () => {
    for (const r of ['generator', 'laser', 'shield'] as const) expect(placementHint(r).length).toBeGreaterThan(10)
  })
})

describe('newLaserLocks', () => {
  it('counts a lock once per new target, and again when the target changes', () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    s = { ...s, energy: 1000 }
    s = placeRobot(s, 'laser', 2, 1, QUIET).state
    const prev = new Map<number, number>()
    expect(newLaserLocks(s, prev, QUIET)).toBe(0)
    s = addAlien(s, { type: 'fast', lane: 2, x: 5 }, QUIET)
    expect(newLaserLocks(s, prev, QUIET)).toBe(1)
    expect(newLaserLocks(s, prev, QUIET)).toBe(0)
    s = addAlien(s, { type: 'fast', lane: 2, x: 3 }, QUIET)
    expect(newLaserLocks(s, prev, QUIET)).toBe(1)
    s = { ...s, aliens: [] }
    expect(newLaserLocks(s, prev, QUIET)).toBe(0)
    expect(prev.size).toBe(0)
  })
})

describe('newAlienDamageSteps', () => {
  it("compte un impact par quart de vie perdu, sans jamais modifier l'état", () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    s = addAlien(s, { type: 'fast', lane: 2, x: 5 }, QUIET)
    const prev = new Map<number, number>()
    const a = s.aliens[0]
    const at = (hp: number) => ({ ...s, aliens: [{ ...a, hp }] })
    expect(newAlienDamageSteps(at(a.maxHp), prev)).toBe(0)
    expect(newAlienDamageSteps(at(a.maxHp * 0.9), prev)).toBe(0)
    expect(newAlienDamageSteps(at(a.maxHp * 0.7), prev)).toBe(1)
    expect(newAlienDamageSteps(at(a.maxHp * 0.6), prev)).toBe(0)
    expect(newAlienDamageSteps(at(a.maxHp * 0.1), prev)).toBe(1)
    expect(newAlienDamageSteps(at(a.maxHp * 0.01), prev)).toBe(0)
    const frozen = at(a.maxHp * 0.5)
    const before = JSON.stringify(frozen)
    newAlienDamageSteps(frozen, prev)
    expect(JSON.stringify(frozen)).toBe(before)
    expect(newAlienDamageSteps({ ...s, aliens: [] }, prev)).toBe(0)
    expect(prev.size).toBe(0)
  })
})

describe('speedButtonPulse / speedButtonLabel', () => {
  it('pulse seulement pendant l attente de la 1re vague, après un robot posé, tant que la vitesse n a pas été touchée', () => {
    const g = createGame(TRAINING_LEVEL)
    expect(speedButtonPulse(g, false)).toBe(false) // aucun robot : l'aide de pose passe d'abord
    const r = placeRobot(g, 'generator', 0, 0)
    expect(r.ok).toBe(true)
    const s = r.state
    expect(speedButtonPulse(s, false)).toBe(true)
    expect(speedButtonPulse(s, true)).toBe(false)
    expect(speedButtonPulse({ ...s, speed: 2 }, false)).toBe(false)
    expect(speedButtonPulse({ ...s, paused: true }, false)).toBe(false)
    expect(speedButtonPulse({ ...s, wavesStarted: 1 }, false)).toBe(false)
    expect(speedButtonPulse({ ...s, status: 'defeat' }, false)).toBe(false)
  })
  it('libellé avec la vitesse actuelle', () => {
    expect(speedButtonLabel(1)).toBe('▶ ×1')
    expect(speedButtonLabel(2)).toBe('▶▶ ×2')
  })
})

describe('defeatTip', () => {
  const lost = (setup: (s: ReturnType<typeof createGame>) => void) => {
    const s = createGame(TRAINING_LEVEL, 1)
    setup(s)
    s.status = 'defeat'
    return s
  }
  const robot = (lane: number, col: number, type: 'generator' | 'laser' | 'shield') => ({
    id: lane * 10 + col,
    type,
    lane,
    col,
    hp: 100,
    maxHp: 100,
    nextActionTick: 0,
  })
  const breach = (lane: number) => ({
    id: 999,
    type: 'fast' as const,
    lane,
    x: -0.1,
    hp: 10,
    maxHp: 10,
    skippedShieldId: null,
    skipDone: false,
  })

  it('is null when the game is not lost', () => {
    expect(defeatTip(createGame(TRAINING_LEVEL, 1))).toBeNull()
  })
  it('suggests generators first', () => {
    const s = lost((g) => {
      g.robots = [robot(0, 2, 'laser')]
      g.aliens = [breach(0)]
      g.energy = 0
    })
    expect(defeatTip(s)).toContain('Générateurs')
  })
  it('names the breached lane without laser (1-based)', () => {
    const s = lost((g) => {
      g.robots = [robot(0, 0, 'generator'), robot(1, 2, 'laser')]
      g.aliens = [breach(2)]
      g.energy = 0
    })
    expect(defeatTip(s)).toContain('Ligne 3')
  })
  it('flags unspent energy', () => {
    const s = lost((g) => {
      g.robots = [robot(0, 0, 'generator'), robot(2, 2, 'laser')]
      g.aliens = [breach(2)]
      g.energy = 250
    })
    expect(defeatTip(s)).toContain('250')
  })
  it('suggests a shield, then a second laser', () => {
    const s = lost((g) => {
      g.robots = [robot(0, 0, 'generator'), robot(2, 2, 'laser')]
      g.aliens = [breach(2)]
      g.energy = 0
    })
    expect(defeatTip(s)).toContain('Bouclier')
    s.robots.push(robot(2, 4, 'shield'))
    expect(defeatTip(s)).toContain('2e Laser')
  })
  it('does not change the score', () => {
    const s = lost((g) => {
      g.aliens = [breach(0)]
    })
    const before = computeScore(s)
    defeatTip(s)
    expect(computeScore(s)).toBe(before)
  })
})

describe('waveCountLabel (accueil, courbe de difficulté)', () => {
  it('Tanks plafonnés comme dans le moteur, autres types inchangés', () => {
    expect(waveCountLabel('tank', 12)).toBe(String(GAME_CONFIG.waves.maxTanksPerGroup))
    expect(waveCountLabel('tank', 5)).toBe('5')
    expect(waveCountLabel('rapide', 12)).toBe('12')
    expect(waveCountLabel('volant', 6)).toBe('6')
  })
  it('donnée absente : « n/d », jamais 0', () => {
    expect(waveCountLabel('tank', null)).toBe('n/d')
    expect(waveCountLabel(undefined, undefined)).toBe('n/d')
    expect(waveCountLabel('rapide', Number.NaN)).toBe('n/d')
  })
})

describe('alienNameFr', () => {
  it('donne le nom français du type d alien, « n/d » si absent ou inconnu (jamais vide)', () => {
    expect(alienNameFr('rapide')).toBe('Rapide')
    expect(alienNameFr('tank')).toBe('Tank')
    expect(alienNameFr('volant')).toBe('Volant')
    expect(alienNameFr(undefined)).toBe('n/d')
    expect(alienNameFr(null)).toBe('n/d')
    expect(alienNameFr('inconnu')).toBe('n/d')
    expect(alienNameFr('rapide').toUpperCase()).toBe('RAPIDE')
  })
})

describe('boardA11yLabel', () => {
  it('describes robots and the nearest alien per lane without touching the score', () => {
    let s = createGame(EMPTY_LEVEL, 1, QUIET)
    const bot = (id: number, type: 'generator' | 'laser', col: number) => ({
      id,
      type,
      lane: 0,
      col,
      hp: 100,
      maxHp: 100,
      nextActionTick: 0,
    })
    s = { ...s, robots: [bot(1, 'generator', 0), bot(2, 'laser', 1), bot(3, 'laser', 2)] }
    s = addAlien(s, { type: 'fast', lane: 0, x: 3.4 }, QUIET)
    s = addAlien(s, { type: 'tank', lane: 0, x: 6 }, QUIET)
    s = addAlien(s, { type: 'fast', lane: 2, x: 1.2 }, QUIET)
    const before = computeScore(s)
    const label = boardA11yLabel(s, QUIET)
    expect(label).toContain('Ligne 1 : Générateur, 2 Lasers ; 2 aliens, le plus proche à 3 cases')
    expect(label).toContain('Ligne 2 : aucun robot')
    expect(label).toContain('Ligne 3 : aucun robot ; 1 alien, le plus proche à 1 case')
    expect(label.match(/Ligne /g)?.length).toBe(5)
    expect(computeScore(s)).toBe(before)
  })
})

describe('tokenText', () => {
  it('adds an arrow that doubles the up/down colour, none when unknown', () => {
    expect(tokenText({ symbol: 'BONK', pct: '-12.00 %', down: true })).toBe('BONK ▼ -12.00 %')
    expect(tokenText({ symbol: 'JUP', pct: '+3.10 %', down: false })).toBe('JUP ▲ +3.10 %')
    expect(tokenText({ symbol: 'WIF', pct: 'n/d', down: null })).toBe('WIF n/d')
  })
})

describe('resultRank (écran de résultats, visuel seul)', () => {
  it('attribue S, A ou B en victoire selon le score', () => {
    expect(resultRank({ victory: true, score: 2600, waves: 6, totalWaves: 6 })).toMatchObject({
      grade: 'S',
      symbol: '★',
      stars: '★★★',
      tone: 'gold',
    })
    expect(resultRank({ victory: true, score: 1500, waves: 6, totalWaves: 6 })).toMatchObject({
      grade: 'A',
      symbol: '◆',
      stars: '★★☆',
      tone: 'accent',
    })
    expect(resultRank({ victory: true, score: 900, waves: 3, totalWaves: 3 })).toMatchObject({
      grade: 'B',
      symbol: '▲',
      stars: '★☆☆',
      tone: 'up',
    })
  })
  it('attribue B sur une défaite tardive (>= 60 % des vagues) et C sinon', () => {
    expect(resultRank({ victory: false, score: 800, waves: 4, totalWaves: 6 }).grade).toBe('B')
    expect(resultRank({ victory: false, score: 200, waves: 2, totalWaves: 6 })).toMatchObject({
      grade: 'C',
      symbol: '●',
      stars: '☆☆☆',
      tone: 'warn',
    })
  })
  it('gère les entrées non finies ou nulles sans lever d’erreur', () => {
    expect(resultRank({ victory: false, score: Number.NaN, waves: 0, totalWaves: 0 }).grade).toBe('C')
  })
})

describe('recordSummary (badge record, visuel seul)', () => {
  it('affiche le gain quand un précédent record est battu', () => {
    expect(recordSummary({ best: 1850, previous: 1500, isNew: true }, 1850)).toEqual({
      kind: 'new',
      delta: 350,
      text: '★ NOUVEAU RECORD (+350 pts) ★',
    })
  })
  it('affiche un premier record sans écart chiffré', () => {
    expect(recordSummary({ best: 900, previous: null, isNew: true }, 900)).toEqual({
      kind: 'new',
      delta: null,
      text: '★ NOUVEAU RECORD ★',
    })
  })
  it('affiche l’écart restant ou l’égalité quand le record tient', () => {
    expect(recordSummary({ best: 2000, previous: 2000, isNew: false }, 1650)).toEqual({
      kind: 'best',
      remaining: 350,
      text: 'Meilleur : 2000 pts (à 350 pts)',
    })
    expect(recordSummary({ best: 2000, previous: 2000, isNew: false }, 2000)).toEqual({
      kind: 'best',
      remaining: 0,
      text: 'Record égalé : 2000 pts',
    })
    expect(recordSummary(null, 500)).toBeNull()
  })
})

describe('breakdownRatio', () => {
  it('retourne une proportion bornée entre 0 et 1', () => {
    expect(breakdownRatio(250, 1000)).toBeCloseTo(0.25)
    expect(breakdownRatio(1200, 1000)).toBe(1)
    expect(breakdownRatio(0, 1000)).toBe(0)
    expect(breakdownRatio(100, 0)).toBe(0)
    expect(breakdownRatio(Number.NaN, 1000)).toBe(0)
  })
})

describe('podiumBadge & podiumOrder (classement, visuel seul)', () => {
  it('attribue un symbole géométrique distinct aux 3 premières places et null ensuite', () => {
    expect(podiumBadge(1)).toMatchObject({ symbol: '★', tone: 'gold' })
    expect(podiumBadge(2)).toMatchObject({ symbol: '◆', tone: 'silver' })
    expect(podiumBadge(3)).toMatchObject({ symbol: '▲', tone: 'bronze' })
    expect(podiumBadge(4)).toBeNull()
    expect(podiumBadge(0)).toBeNull()
  })
  it('place le #1 au centre sur le podium dès 2 joueurs', () => {
    const mk = (rank: number) => ({ rank, wallet: 'w' + rank, score: 1000 - rank * 100 })
    expect(podiumOrder([mk(1)]).map((r) => r.rank)).toEqual([1])
    expect(podiumOrder([mk(1), mk(2)]).map((r) => r.rank)).toEqual([2, 1])
    expect(podiumOrder([mk(1), mk(2), mk(3), mk(4)]).map((r) => r.rank)).toEqual([2, 1, 3])
    expect(podiumOrder([])).toEqual([])
  })
})

describe('leaderboardMySummary & leaderboardScoreRatio', () => {
  const top = [
    { rank: 1, wallet: 'alice', score: 2400 },
    { rank: 2, wallet: 'bob', score: 2150 },
    { rank: 3, wallet: 'cara', score: 2150 },
  ]
  it('met en avant le leader du jour ou l’écart au rang juste au-dessus', () => {
    expect(leaderboardMySummary(top, 'alice')).toMatchObject({
      rank: 1,
      gapToAbove: null,
      text: '★ LEADER DU JOUR',
    })
    expect(leaderboardMySummary(top, 'bob')).toMatchObject({
      rank: 2,
      gapToAbove: 250,
      aboveRank: 1,
      text: 'À 250 pts du #1',
    })
    expect(leaderboardMySummary(top, 'cara')).toMatchObject({
      rank: 3,
      gapToAbove: 0,
      aboveRank: 2,
      text: 'À égalité avec #2',
    })
    expect(leaderboardMySummary(top, 'unknown')).toBeNull()
    expect(leaderboardMySummary(top, null)).toBeNull()
  })
  it('calcule une proportion de barre bornée entre 0 et 1', () => {
    expect(leaderboardScoreRatio(1200, 2400)).toBeCloseTo(0.5)
    expect(leaderboardScoreRatio(2400, 2400)).toBe(1)
    expect(leaderboardScoreRatio(0, 2400)).toBe(0)
    expect(leaderboardScoreRatio(100, 0)).toBe(0)
  })
  it('résume le classement du jour (record, moyenne, seuil) et retourne null si vide', () => {
    expect(leaderboardStats([])).toBeNull()
    expect(leaderboardStats(top)).toEqual({
      count: 3,
      topScore: 2400,
      avgScore: 2233,
      entryScore: 2150,
    })
    expect(leaderboardStats([{ score: Number.NaN }, { score: -50 }, { score: 800.9 }])).toEqual({
      count: 3,
      topScore: 800,
      avgScore: 267,
      entryScore: 800,
    })
  })
})

describe('dailyThreatBadge, alienShapeSymbol, robotBuffView & formatBestScore (accueil, visuel seul)', () => {
  it('dailyThreatBadge reflète marché baissier, boss, vagues intenses ou standard', () => {
    expect(dailyThreatBadge({ ...daily, bearMarket: true, boss: { token: tok('BONK', -25), hp: 900 } })).toMatchObject({
      symbol: '▲',
      tone: 'danger',
    })
    expect(dailyThreatBadge({ ...daily, bearMarket: true, boss: null })).toMatchObject({
      symbol: '▲',
      label: 'MARCHÉ BAISSIER',
      tone: 'danger',
    })
    expect(dailyThreatBadge({ ...daily, bearMarket: false, boss: { token: tok('BONK', -25), hp: 900 } })).toMatchObject({
      symbol: '◆',
      tone: 'boss',
    })
    expect(dailyThreatBadge({ ...daily, bearMarket: false, boss: null, waves: [] })).toMatchObject({
      symbol: '●',
      tone: 'up',
    })
  })

  it('alienShapeSymbol distingue chaque type d’alien sans couleur', () => {
    expect(alienShapeSymbol('rapide')).toBe('●')
    expect(alienShapeSymbol('tank')).toBe('■')
    expect(alienShapeSymbol('volant')).toBe('▲')
    expect(alienShapeSymbol(undefined)).toBe('·')
  })

  it('robotBuffView traduit les robots en français et affiche n/d si donnée absente', () => {
    const gen = robotBuffView({ robot: 'generateur', token: tok('RAY', 12.345), bonusPct: 12.3 })
    expect(gen).toEqual({
      robotType: 'generator',
      name: 'Générateur',
      bonusText: '+12 %',
      tokenLine: 'RAY ▲ +12.35 %',
      down: false,
    })
    const missing = robotBuffView({
      robot: 'bouclier',
      token: { ...tok('', null), symbol: '' },
      bonusPct: Number.NaN,
    })
    expect(missing).toEqual({
      robotType: 'shield',
      name: 'Bouclier',
      bonusText: 'n/d',
      tokenLine: 'n/d',
      down: null,
    })
  })

  it('formatBestScore affiche n/d si absent, jamais 0 inventé', () => {
    expect(formatBestScore(null)).toBe('n/d')
    expect(formatBestScore(undefined)).toBe('n/d')
    expect(formatBestScore(Number.NaN)).toBe('n/d')
    expect(formatBestScore(-10)).toBe('n/d')
    expect(formatBestScore(1450.9)).toBe('1450 pts')
  })
})
