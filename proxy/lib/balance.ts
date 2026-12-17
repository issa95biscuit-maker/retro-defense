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
export const HP_MULT_CAP = 2;

/** Nombre d'aliens par vague = BASE_COUNT + arrondi(volume / VOLUME_PER_ALIEN), plafonné à MAX_COUNT. */
export const BASE_COUNT = 4;
export const VOLUME_PER_ALIEN = 5_000_000;
export const MAX_COUNT = 10;
/** Plafond propre aux Tanks (lents et costauds) : évite un mur de Tanks. Aligné avec GAME_CONFIG.waves.maxTanksPerGroup. */
export const TANK_MAX_COUNT = 8;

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

// ---------------------------------------------------------------- score signé (POST /api/score)

/** Envois acceptés par wallet et par jour (UTC). */
export const SCORE_MAX_SUBMISSIONS_PER_DAY = 10;
/** Durées de vie Redis (secondes). */
export const SCORE_NONCE_TTL_S = 2 * 24 * 3600;
export const SCORE_SUBMISSIONS_TTL_S = 2 * 24 * 3600;
export const SCORE_LEADERBOARD_TTL_S = 30 * 24 * 3600;
/** Taille maximale du corps de la requête (octets). */
export const SCORE_MAX_BODY_BYTES = 2048;

/** Plausibilité : score max = éliminés × SCORE_KILL_POINTS + énergie max + bonus de victoire + points cockpit max. */
export const SCORE_KILL_POINTS = 10;
export const SCORE_VICTORY_BONUS = 500;
/** Énergie maximale restante en fin de partie. */
export const SCORE_ENERGY_CAP = 3000;
/**
 * Points cockpit maximum sur toute une partie. L'appli n'autorise qu'UNE session Cockpit par partie (`cockpitAvailable`
 * dans src/game/view.ts : ouverte dès la vague 2 (`COCKPIT_UNLOCK_WAVE`) ou à l'arrivée du boss, jamais deux fois) ; le plafond reste large
 * (15 s de tirs + vaisseau-mère) pour ne jamais refuser un score honnête.
 */
export const SCORE_COCKPIT_CAP = 1500;
/** Éliminations autorisées quand le niveau du jour est inconnu. */
export const SCORE_DEFAULT_MAX_KILLS = 400;
/** Plafond dur d'éliminations, quel que soit le niveau. */
export const SCORE_MAX_KILLS_CAP = 2000;
/** Le boss compte pour ce nombre d'éliminations. */
export const SCORE_BOSS_KILLS = 1;

// ---------------------------------------------------------------- résilience CoinGecko

/** Délai maximum d'une tentative (ms). */
export const CG_ATTEMPT_TIMEOUT_MS = 4000;
/** Nombre de nouvelles tentatives après la première (429 / 5xx / réseau). */
export const CG_MAX_RETRIES = 2;
/** Attente avant chaque nouvelle tentative (ms) : 400, puis 1200. Un en-tête Retry-After court est respecté. */
export const CG_BACKOFF_MS = [400, 1200] as const;
/** Attente maximale acceptée via Retry-After (ms). */
export const CG_RETRY_AFTER_CAP_MS = 1500;
/** Budget total d'un appel avec ses tentatives (ms) : on n'en relance plus au-delà. */
export const CG_TOTAL_BUDGET_MS = 8000;

// ---------------------------------------------------------------- limites de débit

/** Requêtes par minute et par IP (routes de lecture). */
export const RATE_LIMIT_PER_MIN = 30;
/** Requêtes par minute et par IP pour POST /api/score (plus strict). */
export const RATE_LIMIT_SCORE_PER_MIN = 8;

/** Tolérance (secondes) après 00:00 UTC pendant laquelle un score signé avec la date de la veille reste accepté (partie finie après minuit). */
export const SCORE_DATE_GRACE_S = 600;
