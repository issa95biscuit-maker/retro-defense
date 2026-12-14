import { SCORE_CONFIG, ScoreConfig } from './config';

/**
 * Forme du niveau du jour utilisée pour borner le score : c'est la VRAIE forme produite par
 * generateLevel() (proxy/lib/level.ts) : une vague = un type d'alien avec `count` aliens,
 * plus un boss éventuel.
 */
export interface ScoreLevel {
  waves?: { count?: number | null }[] | null;
  boss?: unknown;
}

/**
 * Score maximum d'une partie légitime :
 *   éliminés × 10 + plafond d'énergie + 500 (victoire) + plafond cockpit.
 * éliminés = total des aliens du niveau (+ boss). Niveau inconnu : defaultMaxKills.
 */
export function plausibleMaxScore(level?: ScoreLevel | null, cfg: ScoreConfig = SCORE_CONFIG): number {
  const p = cfg.plausibility;
  let kills = p.defaultMaxKills;
  if (level && Array.isArray(level.waves)) {
    kills = 0;
    for (const w of level.waves) {
      const c = typeof w?.count === 'number' && Number.isFinite(w.count) ? Math.max(Math.floor(w.count), 0) : 0;
      kills += c;
    }
    if (level.boss) kills += p.bossKills;
  }
  kills = Math.min(kills, p.maxKillsCap);
  return kills * p.killPoints + p.energyCap + p.victoryBonus + p.cockpitCap;
}
