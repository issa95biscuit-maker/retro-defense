/**
 * Logs structurés (une ligne JSON par événement) — sans donnée personnelle :
 *  - jamais de signature, message signé, nonce, clé ni jeton (champs supprimés) ;
 *  - un wallet n'est jamais journalisé en entier : seulement un préfixe de 4 caractères ;
 *  - pas d'adresse IP.
 */

const DROP = /signature|message|nonce|key|token|secret|authorization|cookie|ip$/i;
const WALLET = /wallet|publickey/i;

/** Préfixe court d'un wallet (« 6yfN… »), jamais l'adresse complète. */
export function shortWallet(w: unknown): string {
  return typeof w === 'string' && w.length >= 8 ? `${w.slice(0, 4)}…` : 'n/d';
}

export function sanitize(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (WALLET.test(k)) out[k] = shortWallet(v);
    else if (DROP.test(k)) continue;
    else if (typeof v === 'string') out[k] = v.slice(0, 120);
    else if (typeof v === 'number' || typeof v === 'boolean' || v === null) out[k] = v;
  }
  return out;
}

type Level = 'info' | 'warn' | 'error';

/** Silencieux pendant les tests Jest. */
export function log(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  if (process.env.JEST_WORKER_ID) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...sanitize(fields) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
