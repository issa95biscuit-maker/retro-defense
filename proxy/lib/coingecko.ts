import {
  CATEGORY,
  CG_ATTEMPT_TIMEOUT_MS,
  CG_BACKOFF_MS,
  CG_MAX_RETRIES,
  CG_RETRY_AFTER_CAP_MS,
  CG_TOTAL_BUDGET_MS,
  PER_PAGE,
} from './balance';
import type { MarketCoin } from './level';
import { log } from './log';

const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';
const PUBLIC_BASE = 'https://api.coingecko.com/api/v3';

/** 'pro' si COINGECKO_API_KEY est posée (Vercel), sinon 'public' (API publique sans clé). Aucun secret ici. */
export type CgSource = 'pro' | 'public';

export function coingeckoSource(): CgSource {
  return process.env.COINGECKO_API_KEY ? 'pro' : 'public';
}

/** Attente injectable (tests). */
export const timing = {
  sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};

/** Erreur « propre » : jamais la clé ni l'URL complète. */
export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    public readonly retryable: boolean,
  ) {
    super(`upstream_${status}`);
  }
}

function retryAfterMs(res: Response): number | null {
  const v = res.headers?.get?.('retry-after');
  if (!v) return null;
  const s = Number(v);
  return Number.isFinite(s) && s >= 0 ? Math.min(s * 1000, CG_RETRY_AFTER_CAP_MS) : null;
}

async function attempt<T>(url: string, headers: Record<string, string>): Promise<{ ok: true; value: T } | { ok: false; err: UpstreamError; wait: number | null }> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(CG_ATTEMPT_TIMEOUT_MS) });
    if (res.ok) return { ok: true, value: (await res.json()) as T };
    const retryable = res.status === 429 || res.status >= 500;
    return { ok: false, err: new UpstreamError(res.status, retryable), wait: retryAfterMs(res) };
  } catch {
    // réseau / timeout / JSON illisible : on retente
    return { ok: false, err: new UpstreamError(0, true), wait: null };
  }
}

/** GET avec nouvelles tentatives (backoff) sur 429 / 5xx / réseau, dans un budget de temps borné. */
async function cg<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  const base = key ? PRO_BASE : PUBLIC_BASE;
  const url = `${base}${path}?${new URLSearchParams(params).toString()}`;
  const headers: Record<string, string> = { accept: 'application/json' };
  if (key) headers['x-cg-pro-api-key'] = key;

  const started = timing.now();
  let last = new UpstreamError(0, true);
  for (let i = 0; i <= CG_MAX_RETRIES; i++) {
    const r = await attempt<T>(url, headers);
    if (r.ok) return r.value;
    last = r.err;
    if (!last.retryable || i === CG_MAX_RETRIES) break;
    const wait = r.wait ?? CG_BACKOFF_MS[Math.min(i, CG_BACKOFF_MS.length - 1)];
    if (timing.now() - started + wait + CG_ATTEMPT_TIMEOUT_MS > CG_TOTAL_BUDGET_MS) break;
    log('warn', 'coingecko_retry', { path, status: last.status, attempt: i + 1, waitMs: wait });
    await timing.sleep(wait);
  }
  log('error', 'coingecko_failed', { path, status: last.status, source: coingeckoSource() });
  throw last;
}

/** Garde les seuls éléments qui ressemblent à un token (objet avec un id texte). Les champs manquants restent absents (→ null plus loin). */
export function cleanMarkets(raw: unknown): MarketCoin[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (c): c is MarketCoin => typeof c === 'object' && c !== null && typeof (c as { id?: unknown }).id === 'string' && (c as { id: string }).id !== '',
  );
}

/** GET /coins/markets — tokens de l'écosystème Solana, triés par market cap. */
export async function fetchMarkets(): Promise<MarketCoin[]> {
  const raw = await cg<unknown>('/coins/markets', {
    vs_currency: 'usd',
    category: CATEGORY,
    order: 'market_cap_desc',
    per_page: String(PER_PAGE),
    page: '1',
    price_change_percentage: '24h',
  });
  return cleanMarkets(raw);
}

/** GET /simple/price — prix et variation 24 h du SOL (absent = null, jamais 0). */
export async function fetchSol(): Promise<{ price: number | null; change24h: number | null }> {
  const r = await cg<Record<string, { usd?: number; usd_24h_change?: number | null }> | null>('/simple/price', {
    ids: 'solana',
    vs_currencies: 'usd',
    include_24hr_change: 'true',
  });
  const s = r?.solana ?? {};
  return {
    price: typeof s.usd === 'number' && Number.isFinite(s.usd) ? s.usd : null,
    change24h: typeof s.usd_24h_change === 'number' && Number.isFinite(s.usd_24h_change) ? s.usd_24h_change : null,
  };
}
