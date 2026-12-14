import type { DailyLevel } from './level-types'
import type { LevelInput } from './types'

/**
 * Adapte le niveau du jour du proxy (GET /api/daily-level) à l'entrée du moteur.
 * Règle « n/d » : une valeur absente (null / non finie) reste null → le moteur applique
 * sa valeur par défaut (PV de base, bonus 0, intervalle 25 s). Jamais de 0 inventé.
 */
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function fromDailyLevel(level: DailyLevel): LevelInput {
  const bonuses: NonNullable<LevelInput['robotBonuses']> = {}
  for (const b of level.robotBuffs ?? []) {
    const pct = num(b?.bonusPct)
    if (b?.robot === 'generateur') bonuses.generator = pct
    else if (b?.robot === 'laser') bonuses.laser = pct
    else if (b?.robot === 'bouclier') bonuses.shield = pct
  }
  return {
    name: 'Niveau du jour',
    date: typeof level.date === 'string' ? level.date : null,
    waveIntervalSec: num(level.waveIntervalS),
    robotBonuses: bonuses,
    waves: (level.waves ?? []).map((w) => ({
      aliens: w ? [{ type: w.alienType, hp: num(w.hp), count: num(w.count) ?? 0 }] : [], // vague nulle : vide, index conservé
    })),
    boss: level.boss ? { hp: num(level.boss.hp) } : null,
  }
}
