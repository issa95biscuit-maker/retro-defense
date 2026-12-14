import { describe, expect, it } from '@jest/globals'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import { buildScoreMessage, parseScoreMessage } from './scoreMessage'
import { encodeBase58, extractSignature, postScore, submitResultText, uuidV4, type SubmitResult } from './submitScore'

const kp = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7))
const wallet = bs58.encode(kp.publicKey)

function fakeFetch(status: number, body: unknown, capture?: { url?: string; body?: string }) {
  return async (url: string, init: { body: string }) => {
    if (capture) {
      capture.url = url
      capture.body = init.body
    }
    return { status, json: async () => body }
  }
}

describe('uuidV4', () => {
  it('produces lowercase v4 accepted by buildScoreMessage', () => {
    for (let i = 0; i < 20; i++) {
      const n = uuidV4()
      expect(n).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(() => buildScoreMessage({ date: '2026-12-15', score: 1, wallet, nonce: n })).not.toThrow()
    }
  })
  it('uses the injected random source', () => {
    expect(uuidV4((n) => new Uint8Array(n))).toBe('00000000-0000-4000-8000-000000000000')
  })
})

describe('extractSignature', () => {
  const message = new TextEncoder().encode(
    buildScoreMessage({ date: '2026-12-15', score: 935, wallet, nonce: uuidV4() }),
  )
  const sig = nacl.sign.detached(message, kp.secretKey)
  it('accepts a bare 64-byte signature', () => {
    expect(extractSignature(sig, message, kp.publicKey)).toEqual(sig)
  })
  it('accepts message + signature (signature at the end)', () => {
    const joined = new Uint8Array([...message, ...sig])
    expect(extractSignature(joined, message, kp.publicKey)).toEqual(sig)
  })
  it('accepts signature + message (nacl.sign format)', () => {
    expect(extractSignature(nacl.sign(message, kp.secretKey), message, kp.publicKey)).toEqual(sig)
  })
  it('rejects a wrong key or garbage', () => {
    const other = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(9))
    expect(extractSignature(sig, message, other.publicKey)).toBeNull()
    expect(extractSignature(new Uint8Array(10), message, kp.publicKey)).toBeNull()
  })
  it('base58 roundtrip', () => {
    expect(bs58.decode(encodeBase58(sig))).toEqual(sig)
  })
})

describe('postScore', () => {
  const body = { message: 'm', signature: 's', publicKey: wallet }
  it('posts JSON to /api/score and maps 200', async () => {
    const cap: { url?: string; body?: string } = {}
    const r = await postScore(
      'https://p.example',
      body,
      fakeFetch(200, { ok: true, improved: true, best: 935, score: 935 }, cap),
    )
    expect(cap.url).toBe('https://p.example/api/score')
    expect(JSON.parse(cap.body as string)).toEqual(body)
    expect(r).toEqual({ kind: 'ok', improved: true, best: 935, score: 935 })
  })
  it('maps error codes', async () => {
    const r = await postScore('https://p', body, fakeFetch(429, { ok: false, error: 'too_many_submissions' }))
    expect(r).toEqual({ kind: 'error', status: 429, code: 'too_many_submissions' })
  })
  it('network failure / no proxy => network, never throws', async () => {
    const boom = async () => {
      throw new Error('offline')
    }
    expect(await postScore('https://p', body, boom)).toEqual({ kind: 'network' })
    expect(await postScore('', body, fakeFetch(200, {}))).toEqual({ kind: 'network' })
  })
  it('non-JSON body is handled', async () => {
    const f = async () => ({ status: 503, json: async () => Promise.reject(new Error('html')) })
    expect(await postScore('https://p', body, f)).toEqual({ kind: 'error', status: 503, code: null })
  })
})

describe('submitResultText', () => {
  const cases: [SubmitResult, RegExp][] = [
    [{ kind: 'ok', improved: true, best: 935, score: 935 }, /nouveau meilleur score du jour \(935\)/],
    [{ kind: 'ok', improved: false, best: 1200, score: 935 }, /reste 1200/],
    [{ kind: 'ok', improved: false, best: null, score: null }, /reste n\/d/],
    [{ kind: 'error', status: 400, code: 'date_mismatch' }, /date du jour/],
    [{ kind: 'error', status: 401, code: 'bad_signature' }, /Signature invalide/],
    [{ kind: 'error', status: 409, code: 'nonce_reused' }, /déjà été envoyé/],
    [{ kind: 'error', status: 422, code: 'implausible_score' }, /non plausible/],
    [{ kind: 'error', status: 429, code: 'too_many_submissions' }, /10 envois/],
    [{ kind: 'error', status: 429, code: 'too_many_requests' }, /une minute/],
    [{ kind: 'error', status: 503, code: 'unavailable' }, /indisponible/],
    [{ kind: 'network' }, /n\/d/],
  ]
  it.each(cases)('%j', (r, re) => {
    expect(submitResultText(r).text).toMatch(re)
  })
})

describe('message compatibility', () => {
  it('the built message parses back (same format as the proxy)', () => {
    const nonce = uuidV4()
    const m = buildScoreMessage({ date: '2026-12-15', score: 42, wallet, nonce })
    expect(parseScoreMessage(m)).toEqual({ date: '2026-12-15', score: 42, wallet, nonce })
  })
})
