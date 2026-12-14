/**
 * Soucoupe 3D du boss (PURE, testée) : anneaux de sommets calculés une fois, tournés et projetés à chaque image
 * dans un tampon pré-alloué (aucune allocation). Unité : rayon du bord = 1 ; y vers le bas.
 */
export interface Ring {
  y: number
  r: number
}
export const SAUCER_RINGS: readonly Ring[] = [
  { y: 0.12, r: 0.6 }, // dessous
  { y: 0, r: 1 }, // bord
  { y: -0.1, r: 0.8 }, // coque haute
  { y: -0.17, r: 0.44 }, // base du dôme
  { y: -0.4, r: 0.3 },
  { y: -0.52, r: 0.12 }, // sommet du dôme
]
export const RIM_RING = 1

export interface SaucerBuffer {
  segments: number
  cos: Float64Array
  sin: Float64Array
  /** x, y, profondeur (z > 0 = face arrière) par sommet ; index = (anneau * segments + i) * 3. */
  out: Float64Array
}

export function makeSaucerBuffer(segments: number): SaucerBuffer {
  const n = Math.max(Math.floor(segments), 3)
  const cos = new Float64Array(n)
  const sin = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    cos[i] = Math.cos((i / n) * Math.PI * 2)
    sin[i] = Math.sin((i / n) * Math.PI * 2)
  }
  return { segments: n, cos, sin, out: new Float64Array(SAUCER_RINGS.length * n * 3) }
}

/** Rotation autour de l'axe vertical (angle), inclinaison vers la caméra (tilt, radians), perspective (focal). */
export function projectSaucer(b: SaucerBuffer, angle: number, tilt: number, focal: number): void {
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const n = b.segments
  for (let r = 0; r < SAUCER_RINGS.length; r++) {
    const ring = SAUCER_RINGS[r]
    for (let i = 0; i < n; i++) {
      // rotation Y
      const x0 = ring.r * (b.cos[i] * ca - b.sin[i] * sa)
      const z0 = ring.r * (b.sin[i] * ca + b.cos[i] * sa)
      // inclinaison X : on voit le dessus
      const y1 = ring.y * ct - z0 * st
      const z1 = ring.y * st + z0 * ct
      const k = focal / (focal + z1)
      const o = (r * n + i) * 3
      b.out[o] = x0 * k
      b.out[o + 1] = y1 * k
      b.out[o + 2] = z1
    }
  }
}
