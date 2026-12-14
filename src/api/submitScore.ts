import bs58 from 'bs58'
import nacl from 'tweetnacl'

/**
 * Envoi du score signé (J4, côté appli). Logique PURE et testable : le fetch est injecté.
 * POST {PROXY_URL}/api/score  body = { message, signature (base58), publicKey (base58) }.
 * Ne lève jamais : toutes les issues sont des valeurs (voir SubmitResult).
 */

export const SIGNATURE_BYTES = 64

export type SubmitResult =
  | { kind: 'ok'; improved: boolean; best: number | null; score: number | null }
  | { kind: 'error'; status: number; code: string | null }
  | { kind: 'network' }

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ status: number; json: () => Promise<unknown> }>

/** UUID v4 en minuscules (nonce). Utilise crypto.randomUUID / getRandomValues si présents. */
export function uuidV4(rand?: (n: number) => Uint8Array): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }
  if (!rand && typeof g.crypto?.randomUUID === 'function') {
    try {
      const u = g.crypto.randomUUID().toLowerCase()
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(u)) return u
    } catch {
      // repli ci-dessous
    }
  }
  let b: Uint8Array
  if (rand) b = rand(16)
  else if (typeof g.crypto?.getRandomValues === 'function') b = g.crypto.getRandomValues(new Uint8Array(16))
  else {
    b = new Uint8Array(16)
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  }
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * Extrait la signature ed25519 (64 octets) de ce que renvoie MWA signMessages.
 * Selon le wallet : la signature seule, ou « message + signature » (signature à la fin), voire au début.
 * On garde la variante qui se vérifie avec la clé publique (tweetnacl). null si aucune ne se vérifie.
 */
export function extractSignature(signed: Uint8Array, message: Uint8Array, publicKey: Uint8Array): Uint8Array | null {
  if (!(signed instanceof Uint8Array) || publicKey.length !== 32) return null
  const candidates: Uint8Array[] = []
  if (signed.length === SIGNATURE_BYTES) candidates.push(signed)
  if (signed.length >= SIGNATURE_BYTES) {
    candidates.push(signed.slice(signed.length - SIGNATURE_BYTES))
    candidates.push(signed.slice(0, SIGNATURE_BYTES))
  }
  for (const sig of candidates) {
    try {
      if (nacl.sign.detached.verify(message, sig, publicKey)) return sig
    } catch {
      // essaie la suivante
    }
  }
  return null
}

export function encodeBase58(bytes: Uint8Array): string {
  return bs58.encode(bytes)
}

/** POST /api/score. Ne lève jamais. */
export async function postScore(
  proxyUrl: string,
  body: { message: string; signature: string; publicKey: string },
  fetchImpl: FetchLike,
  timeoutMs = 10000,
): Promise<SubmitResult> {
  if (!proxyUrl) return { kind: 'network' }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null
  try {
    const res = await fetchImpl(`${proxyUrl}/api/score`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl?.signal,
    })
    let json: Record<string, unknown> = {}
    try {
      const j = await res.json()
      if (j && typeof j === 'object') json = j as Record<string, unknown>
    } catch {
      // corps non JSON
    }
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    if (res.status === 200 && json.ok === true) {
      return { kind: 'ok', improved: json.improved === true, best: num(json.best), score: num(json.score) }
    }
    return { kind: 'error', status: res.status, code: typeof json.error === 'string' ? json.error : null }
  } catch {
    return { kind: 'network' }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** Texte français affiché pour chaque issue. */
export function submitResultText(r: SubmitResult): { text: string; tone: 'ok' | 'warn' | 'error' } {
  if (r.kind === 'network') {
    return { text: 'Réseau ou classement injoignable (n/d). Vérifie ta connexion et réessaie.', tone: 'error' }
  }
  if (r.kind === 'ok') {
    const best = r.best === null ? 'n/d' : String(r.best)
    return r.improved
      ? { text: `Score enregistré : nouveau meilleur score du jour (${best}) !`, tone: 'ok' }
      : { text: `Score reçu, mais ton meilleur score du jour reste ${best}.`, tone: 'warn' }
  }
  switch (r.status) {
    case 400:
      return r.code === 'date_mismatch'
        ? { text: 'Le score doit porter la date du jour (UTC). Rejoue le niveau d’aujourd’hui.', tone: 'error' }
        : { text: 'Requête refusée (données invalides).', tone: 'error' }
    case 401:
      return { text: 'Signature invalide : le score n’a pas été accepté.', tone: 'error' }
    case 409:
      return { text: 'Ce score signé a déjà été envoyé.', tone: 'warn' }
    case 413:
      return { text: 'Requête trop volumineuse.', tone: 'error' }
    case 422:
      return { text: 'Score jugé non plausible pour le niveau du jour : refusé.', tone: 'error' }
    case 429:
      return r.code === 'too_many_submissions'
        ? { text: 'Limite atteinte : 10 envois par jour et par wallet.', tone: 'warn' }
        : { text: 'Trop de requêtes. Réessaie dans une minute.', tone: 'warn' }
    case 503:
      return { text: 'Classement momentanément indisponible. Réessaie plus tard.', tone: 'error' }
    default:
      return { text: `Erreur inattendue (${r.status}).`, tone: 'error' }
  }
}
