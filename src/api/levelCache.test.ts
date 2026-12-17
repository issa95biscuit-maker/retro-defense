import { beforeEach, describe, expect, it, jest } from '@jest/globals'

import sample from '@/src/game/daily-level-sample.json'
import type { DailyLevel } from '@/src/game/level-types'

import { isUsableLevel, loadCachedLevel, pickCachedLevel, previousUtcDay, saveCachedLevel } from './levelCache'

// jest.mock est remonté avant les imports ; la fabrique ne lit mockStore qu'à l'appel
const mockStore = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockStore.set(k, v)
    },
  },
}))

const level = (date: string, stale = false): DailyLevel => ({ ...(sample as unknown as DailyLevel), date, stale })

describe('cache disque du niveau du jour', () => {
  beforeEach(() => mockStore.clear())

  it('previousUtcDay : veille UTC, y compris changement de mois/année', () => {
    expect(previousUtcDay('2026-12-16')).toBe('2026-12-15')
    expect(previousUtcDay('2027-01-01')).toBe('2026-12-31')
    expect(previousUtcDay('pas une date')).toBe('')
  })

  it('isUsableLevel : refuse les niveaux incomplets', () => {
    expect(isUsableLevel(level('2026-12-16'))).toBe(true)
    expect(isUsableLevel({ ...level('2026-12-16'), waves: [] })).toBe(false)
    expect(isUsableLevel({ ...level('2026-12-16'), available: false })).toBe(false)
    expect(isUsableLevel({ ...level('2026-12-16'), date: 'hier' })).toBe(false)
    expect(isUsableLevel(null)).toBe(false)
  })

  it('pickCachedLevel : aujourd’hui tel quel, hier marqué stale, plus ancien ou corrompu = rien', () => {
    const today = '2026-12-16'
    const same = pickCachedLevel(JSON.stringify(level(today)), today)
    expect(same).toEqual(level(today))
    expect(same?.stale).toBe(false)
    const yest = pickCachedLevel(JSON.stringify(level('2026-12-15')), today)
    expect(yest?.stale).toBe(true)
    expect(yest?.date).toBe('2026-12-15')
    expect(pickCachedLevel(JSON.stringify(level('2026-12-14')), today)).toBeNull()
    expect(pickCachedLevel(JSON.stringify(level('2026-12-17')), today)).toBeNull()
    expect(pickCachedLevel('pas du json', today)).toBeNull()
    expect(pickCachedLevel(null, today)).toBeNull()
  })

  it('pickCachedLevel : ne fabrique aucune donnée (valeurs absentes restent null)', () => {
    const l = level('2026-12-16')
    l.sol = { change24h: null, price: null }
    l.dataTimestamp = null
    const got = pickCachedLevel(JSON.stringify(l), '2026-12-16')
    expect(got?.sol).toEqual({ change24h: null, price: null })
    expect(got?.dataTimestamp).toBeNull()
  })

  it('save/load : garde un niveau frais, ignore un niveau stale du proxy', async () => {
    await saveCachedLevel(level('2026-12-16'))
    await saveCachedLevel(level('2026-12-10', true)) // n'écrase pas
    expect((await loadCachedLevel('2026-12-16'))?.date).toBe('2026-12-16')
    expect((await loadCachedLevel('2026-12-17'))?.stale).toBe(true)
    expect(await loadCachedLevel('2026-12-18')).toBeNull()
  })
})

describe('fetchDailyLevel avec cache', () => {
  const today = new Date().toISOString().slice(0, 10)
  let proxy: typeof import('./proxy')
  let fetchImpl: () => Promise<unknown>

  beforeEach(() => {
    mockStore.clear()
    process.env.EXPO_PUBLIC_PROXY_URL = 'https://proxy.test'
    jest.resetModules()
    ;(globalThis as { fetch: unknown }).fetch = () => fetchImpl()
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    proxy = require('./proxy')
  })

  it('proxy OK : renvoie le niveau et le garde ; proxy coupé ensuite : rejoue le niveau gardé', async () => {
    fetchImpl = async () => ({ ok: true, json: async () => level(today) })
    const first = await proxy.fetchDailyLevel()
    expect(first.kind).toBe('ok')
    fetchImpl = async () => {
      throw new Error('offline')
    }
    const second = await proxy.fetchDailyLevel()
    expect(second).toEqual({ kind: 'ok', level: level(today) })
  })

  it('proxy coupé sans cache : unavailable (Entraînement)', async () => {
    fetchImpl = async () => {
      throw new Error('offline')
    }
    expect(await proxy.fetchDailyLevel()).toEqual({ kind: 'unavailable' })
  })

  it('proxy sans données et cache d’hier : niveau d’hier marqué stale', async () => {
    mockStore.set('rd:daily-level:v1', JSON.stringify(level(previousUtcDay(today))))
    fetchImpl = async () => ({ ok: true, json: async () => ({ available: false }) })
    const r = await proxy.fetchDailyLevel()
    expect(r.kind === 'ok' && r.level.stale).toBe(true)
  })
})
