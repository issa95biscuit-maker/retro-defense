/**
 * balance.ts — tous les réglages de génération du « niveau du jour ».
 * Modifie ces valeurs pour équilibrer le jeu. Aucune autre logique ici.
 */

/** Volume minimum sur 24 h (USD) pour qu'un token soit pris en compte (écarte les tokens morts). */
export const MIN_VOLUME = 500_000;

/** Catégorie CoinGecko utilisée (vérifiée dans /coins/categories/list). */
export const CATEGORY = 'solana-ecosystem';

/** Nombre de tokens demandés à CoinGecko (tri par market cap décroissante). */
export const PER_PAGE = 100;

/** Nombre de vagues d'aliens (= nombre de tokens en plus forte baisse). */
export const ALIEN_WAVES = 6;

/** Un token dans ce top (rang market cap dans la catégorie) devient un « Tank ». */
export const TANK_TOP_RANK = 30;

/** Au-delà de cette baisse (en %), un token hors top devient « Volant ». Sinon « Rapide ». */
export const FLYER_DROP_PCT = 15;

/** PV de base par type d'alien (doivent rester alignés avec le jeu). */
export const BASE_HP = { rapide: 100, tank: 300, volant: 120 } as const;

/** PV = base × (1 + |variation| / HP_CHANGE_DIVISOR), plafonné à HP_MULT_CAP. */
export const HP_CHANGE_DIVISOR = 20;
export const HP_MULT_CAP = 3;

/** Nombre d'aliens par vague = BASE_COUNT + arrondi(volume / VOLUME_PER_ALIEN), plafonné à MAX_COUNT. */
export const BASE_COUNT = 4;
export const VOLUME_PER_ALIEN = 5_000_000;
export const MAX_COUNT = 12;

/** Les 3 plus fortes hausses renforcent ces robots, dans cet ordre. */
export const BUFFED_ROBOTS = ['generateur', 'laser', 'bouclier'] as const;
/** Bonus max en % (bonus = min(variation, BUFF_CAP_PCT)). */
export const BUFF_CAP_PCT = 50;

/** Temps entre deux vagues (secondes). */
export const WAVE_INTERVAL_S = 25;
/** Si le SOL baisse sur 24 h : +1 vague et intervalle × ce facteur (-10 %). */
export const BEAR_EXTRA_WAVES = 1;
export const BEAR_INTERVAL_FACTOR = 0.9;

/** Le boss apparaît si la plus forte baisse est ≤ -BOSS_DROP_PCT %. */
export const BOSS_DROP_PCT = 20;
/** PV du boss = BOSS_HP_MULT × BOSS_HP_BASE. */
export const BOSS_HP_MULT = 40;
export const BOSS_HP_BASE = BASE_HP.rapide;
