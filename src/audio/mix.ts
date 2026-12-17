/**
 * Mixage des effets sonores (pur, sans dépendance native : testable sous Node).
 * Chaque effet correspond au fichier assets/audio/<nom>.wav généré par scripts/audio/synth.js.
 */
export type Sfx =
  'shoot' | 'hit' | 'kill' | 'combo' | 'wave' | 'boss' | 'cockpit' | 'victory' | 'defeat' | 'click' | 'energy' | 'place' | 'impact'

/** Volume relatif (0..1), taille du pool (sons fréquents = plusieurs lecteurs) et écart minimal entre deux lectures. */
export const MIX: Record<Sfx, { vol: number; pool: number; minGapMs: number }> = {
  shoot: { vol: 0.3, pool: 2, minGapMs: 150 }, // tir laser : discret, 1 max / 150 ms
  hit: { vol: 0.55, pool: 3, minGapMs: 50 },
  kill: { vol: 0.6, pool: 3, minGapMs: 45 },
  combo: { vol: 0.6, pool: 1, minGapMs: 120 },
  wave: { vol: 0.7, pool: 1, minGapMs: 300 },
  boss: { vol: 0.85, pool: 1, minGapMs: 500 },
  cockpit: { vol: 0.7, pool: 1, minGapMs: 300 },
  victory: { vol: 0.8, pool: 1, minGapMs: 500 },
  defeat: { vol: 0.8, pool: 1, minGapMs: 500 },
  click: { vol: 0.35, pool: 2, minGapMs: 30 },
  // tintement du générateur (+25 ⚡) : très discret, plusieurs générateurs du même tick = un seul tintement
  energy: { vol: 0.22, pool: 2, minGapMs: 250 },
  // pose d'un robot : « clonk » grave + bip, distinct du « click » d'interface ; 1 par pose
  place: { vol: 0.45, pool: 2, minGapMs: 80 },
  // laser qui entame un alien sans le tuer (chaque quart de vie perdu) : « tic » très discret, 1 max / 120 ms
  impact: { vol: 0.2, pool: 2, minGapMs: 120 },
}
