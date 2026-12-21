import { describe, expect, test } from '@jest/globals'
import { COCKPIT_CONFIG } from '@/src/game/cockpit'
import {
  cockpitAccuracyLabel,
  cockpitBossDown,
  cockpitStats,
  cockpitSummaryBadge,
  cockpitTimeProgress,
  type CockpitHudData,
} from './cockpitHud'

const baseHud: CockpitHudData = {
  left: 150,
  points: 0,
  hits: 0,
  misses: 0,
  bossHits: 0,
  penalty: 0,
  over: false,
}

describe('cockpitHud (helpers visuels du mode Cockpit)', () => {
  test('cockpitTimeProgress borne la fraction entre 0 et 1', () => {
    expect(cockpitTimeProgress(150)).toBe(1)
    expect(cockpitTimeProgress(75)).toBeCloseTo(0.5, 5)
    expect(cockpitTimeProgress(0)).toBe(0)
    expect(cockpitTimeProgress(-10)).toBe(0)
    expect(cockpitTimeProgress(200)).toBe(1)
    expect(cockpitTimeProgress(Number.NaN)).toBe(0)
    expect(cockpitTimeProgress(50, 10)).toBeCloseTo(0.5, 5)
  })

  test('cockpitAccuracyLabel renvoie n/d sans tir, sinon un pourcentage arrondi', () => {
    expect(cockpitAccuracyLabel(0, 0)).toBe('n/d')
    expect(cockpitAccuracyLabel(5, 0)).toBe('100 %')
    expect(cockpitAccuracyLabel(2, 1)).toBe('67 %')
    expect(cockpitAccuracyLabel(0, 4)).toBe('0 %')
  })

  test('cockpitBossDown requiert un boss présent et au moins mothership.hp tirs', () => {
    const hp = COCKPIT_CONFIG.mothership.hp
    expect(cockpitBossDown(false, hp)).toBe(false)
    expect(cockpitBossDown(true, hp - 1)).toBe(false)
    expect(cockpitBossDown(true, hp)).toBe(true)
  })

  test('cockpitSummaryBadge priorise BOSS ABATTU puis SANS BRÈCHE, sinon null', () => {
    const hp = COCKPIT_CONFIG.mothership.hp
    expect(cockpitSummaryBadge({ ...baseHud, hits: 6, bossHits: hp, penalty: 10 }, true)).toEqual({
      text: 'BOSS ABATTU',
      tone: 'boss',
    })
    expect(cockpitSummaryBadge({ ...baseHud, hits: 4, penalty: 0 }, false)).toEqual({
      text: 'SANS BRÈCHE',
      tone: 'accent',
    })
    expect(cockpitSummaryBadge({ ...baseHud, hits: 0, penalty: 0 }, false)).toBeNull()
    expect(cockpitSummaryBadge({ ...baseHud, hits: 3, penalty: 10 }, false)).toBeNull()
  })

  test('cockpitStats construit les tuiles Pause et Fin avec les bons tons', () => {
    const pauseTiles = cockpitStats({ ...baseHud, left: 25, points: 90, hits: 3, penalty: 10 }, 'pause')
    expect(pauseTiles).toEqual([
      { id: 'time', label: 'TEMPS', value: '2.5 s', tone: 'danger' },
      { id: 'points', label: 'POINTS', value: '+90', tone: 'accent' },
      { id: 'hits', label: 'TOUCHÉS', value: '3', tone: 'text' },
      { id: 'penalty', label: 'ÉNERGIE', value: '-10 ⚡', tone: 'danger' },
    ])

    const endEmpty = cockpitStats({ ...baseHud, left: 0, over: true }, 'end')
    expect(endEmpty.find((t) => t.id === 'accuracy')).toEqual({
      id: 'accuracy',
      label: 'PRÉCISION',
      value: 'n/d',
      tone: 'textDim',
    })
    expect(endEmpty.find((t) => t.id === 'penalty')?.tone).toBe('accent')
  })
})
