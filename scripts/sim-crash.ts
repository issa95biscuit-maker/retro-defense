import { generateLevel } from '../proxy/lib/level'
import { crashCoins } from '../src/game/sim-fixtures'
import { fromDailyLevel } from '../src/game/fromDailyLevel'
import { simulate } from '../src/game/simulate'

const lvl = generateLevel(crashCoins(), { change24h: -4, price: 100 }, new Date('2026-12-15T10:00:00Z'))
console.log(
  lvl.waves.map((w) => w.token.symbol + ' ' + w.alienType + ' ' + w.hp + 'x' + w.count).join(' | '),
  'boss',
  lvl.boss?.hp,
)
for (const st of ['none', 'basic', 'good'] as const)
  for (const seed of [1, 2, 3]) {
    const r = simulate(fromDailyLevel(lvl), st, seed)
    console.log(
      st.padEnd(6),
      seed,
      r.status.padEnd(8),
      r.seconds + ' s',
      'score',
      r.score,
      'kills',
      r.kills,
      'perdus',
      r.robotsLost,
    )
  }
