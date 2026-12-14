import { describe, expect, it } from '@jest/globals'
import { makeSaucerBuffer, projectSaucer, RIM_RING, SAUCER_RINGS } from './saucer3d'

describe('soucoupe 3D', () => {
  it('tampon pré-alloué : un sommet (x, y, z) par anneau et segment', () => {
    const b = makeSaucerBuffer(16)
    expect(b.out.length).toBe(SAUCER_RINGS.length * 16 * 3)
    expect(makeSaucerBuffer(1).segments).toBe(3)
  })
  it('un tour complet redonne la même image ; le bord reste dans le rayon 1,5', () => {
    const b = makeSaucerBuffer(16)
    projectSaucer(b, 0.3, 0.4, 3.2)
    const first = Array.from(b.out)
    projectSaucer(b, 0.3 + Math.PI * 2, 0.4, 3.2)
    b.out.forEach((v, i) => expect(v).toBeCloseTo(first[i], 9))
    for (let i = 0; i < 16; i++) expect(Math.abs(b.out[(RIM_RING * 16 + i) * 3])).toBeLessThan(1.5)
  })
  it('sans inclinaison, le bord est à plat (y = 0) et la moitié arrière a z > 0', () => {
    const b = makeSaucerBuffer(8)
    projectSaucer(b, 0, 0, 3.2)
    let back = 0
    for (let i = 0; i < 8; i++) {
      const o = (RIM_RING * 8 + i) * 3
      expect(b.out[o + 1]).toBeCloseTo(0, 12)
      if (b.out[o + 2] > 1e-9) back++
    }
    expect(back).toBe(3) // 8 segments : 3 strictement derrière, 2 sur le côté, 3 devant
  })
})
