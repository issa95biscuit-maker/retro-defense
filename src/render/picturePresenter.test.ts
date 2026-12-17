import { describe, expect, it } from '@jest/globals'
import { createPicturePresenter, KEEP_PICTURES, type PictureViewApi } from './picturePresenter'

function pic(id: number) {
  return {
    id,
    disposed: false,
    dispose() {
      this.disposed = true
    },
  }
}

describe('createPicturePresenter', () => {
  it("donne chaque image à la vue native (propriété 'picture') sans React", () => {
    const calls: [number, string, unknown][] = []
    const api: PictureViewApi = { setJsiProperty: (id, name, v) => calls.push([id, name, v]) }
    const pr = createPicturePresenter(() => api)
    const a = pic(1)
    expect(pr.present(7, a)).toBe(true)
    expect(calls).toEqual([[7, 'picture', a]])
  })

  it(`garde ${KEEP_PICTURES} images et libère les plus anciennes, dans l'ordre`, () => {
    const pr = createPicturePresenter(() => ({ setJsiProperty: () => {} }))
    const ps = [1, 2, 3, 4, 5].map(pic)
    ps.forEach((p) => pr.present(1, p))
    expect(pr.size()).toBe(KEEP_PICTURES)
    expect(ps.map((p) => p.disposed)).toEqual([true, true, false, false, false])
    pr.clear()
    expect(pr.size()).toBe(0)
    expect(ps.every((p) => p.disposed)).toBe(true)
  })

  it('sans API native : ne fait rien et ne libère rien (repli possible)', () => {
    const pr = createPicturePresenter(() => undefined)
    const a = pic(1)
    expect(pr.present(1, a)).toBe(false)
    expect(pr.size()).toBe(0)
    expect(a.disposed).toBe(false)
  })
})
