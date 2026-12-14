/* Usage : npx tsx scripts/simulate.ts [fichier-niveau.json]  (aucun réseau) */
import { readFileSync } from 'fs'
import { fromDailyLevel } from '../src/game/fromDailyLevel'
import { TRAINING_LEVEL } from '../src/game/levels'
import { simulate, type Strategy } from '../src/game/simulate'
import type { DailyLevel } from '../src/game/level-types'

const file = process.argv[2] ?? 'docs/daily-level-sample.json'
const raw = JSON.parse(readFileSync(file, 'utf8')) as { level?: DailyLevel } & Partial<DailyLevel>
const daily = (raw.level ?? raw) as DailyLevel
const levels = [
  ['niveau du jour', fromDailyLevel(daily)],
  ['entraînement', TRAINING_LEVEL],
] as const
for (const [name, lvl] of levels) {
  for (const strat of ['none', 'basic', 'good'] as Strategy[]) {
    const r = simulate(lvl, strat, 3)
    console.log(
      name.padEnd(15),
      strat.padEnd(6),
      r.status.padEnd(8),
      r.seconds + ' s',
      'score',
      r.score,
      'kills',
      r.kills,
      'perdus',
      r.robotsLost,
      JSON.stringify(r.robots),
    )
  }
}
