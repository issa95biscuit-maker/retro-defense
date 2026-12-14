/**
 * Plateau en perspective (PUR, testé) : homographie 3×3 qui envoie l'espace « cases » du plateau
 * (X en colonnes de 0 à cols + marge, Y en couloirs de 0 à lanes) vers un trapèze à l'écran, comme vu d'une caméra basse.
 * L'inverse sert au toucher : un appui écran redonne exactement la case visée sur le sol.
 */
export type Mat3 = [number, number, number, number, number, number, number, number, number]

export interface PerspectiveOptions {
  /** Largeur du fond du plateau / largeur de l'avant (1 = vue de dessus, sans perspective). */
  topScale: number
  /** Part de la hauteur réservée au ciel / horizon au-dessus du plateau. */
  horizonFrac: number
  /** Marge sous le plateau, en cases avant. */
  bottomPadCells: number
}

export interface BoardView {
  width: number
  height: number
  cols: number
  lanes: number
  /** Colonnes + marge d'arrivée à droite. */
  span: number
  /** Taille d'une case au premier rang (px). */
  frontCell: number
  /** Ligne d'horizon (px). */
  horizonY: number
  /** Cases -> écran (ligne par ligne, format Skia : scaleX skewX transX skewY scaleY transY persp0 persp1 persp2). */
  m: Mat3
  /** Écran -> cases. */
  inv: Mat3
  /** Coins du plateau à l'écran : haut-gauche, haut-droit, bas-droit, bas-gauche. */
  quad: [number, number, number, number, number, number, number, number]
}

/** Carré unité -> quadrilatère (Heckbert). Points : (0,0) (1,0) (1,1) (0,1). */
export function squareToQuad(q: BoardView['quad']): Mat3 {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const dy3 = y0 - y1 + y2 - y3
  let g = 0
  let h = 0
  if (Math.abs(dx3) > 1e-12 || Math.abs(dy3) > 1e-12) {
    const den = dx1 * dy2 - dx2 * dy1
    g = (dx3 * dy2 - dx2 * dy3) / den
    h = (dx1 * dy3 - dx3 * dy1) / den
  }
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]
}

export function mul3(a: Mat3, b: Mat3): Mat3 {
  const r = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]
  return r
}

export function invert3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-15) return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const k = 1 / det
  return [
    A * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    B * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    C * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k,
  ]
}

/** Applique une homographie ; écrit dans out (aucune allocation). */
export function apply3(m: Mat3, x: number, y: number, out: { x: number; y: number }): void {
  const w = m[6] * x + m[7] * y + m[8]
  const iw = Math.abs(w) < 1e-12 ? 0 : 1 / w
  out.x = (m[0] * x + m[1] * y + m[2]) * iw
  out.y = (m[3] * x + m[4] * y + m[5]) * iw
}

export function computeBoardView(
  width: number,
  height: number,
  cols: number,
  lanes: number,
  spawnMarginCells: number,
  o: PerspectiveOptions,
): BoardView {
  const w = Math.max(width, 0)
  const h = Math.max(height, 0)
  const span = cols + spawnMarginCells
  const ts = Math.min(Math.max(o.topScale, 0.3), 1)
  const top = h * Math.min(Math.max(o.horizonFrac, 0), 0.6)
  // hauteur projetée moyenne d'un couloir ≈ (1 + ts) / 2 case avant
  const depth = (lanes * (1 + ts)) / 2 + o.bottomPadCells
  const c0 = Math.max(Math.min(w / span, (h - top) / Math.max(depth, 1e-6)), 0)
  const wb = span * c0
  const bottom = h - o.bottomPadCells * c0
  const boardH = (lanes * (1 + ts) * c0) / 2
  const yTop = bottom - boardH
  const cx = w / 2
  const quad: BoardView['quad'] = [
    cx - (wb * ts) / 2,
    yTop,
    cx + (wb * ts) / 2,
    yTop,
    cx + wb / 2,
    bottom,
    cx - wb / 2,
    bottom,
  ]
  const sq = squareToQuad(quad)
  const scale: Mat3 = [1 / span, 0, 0, 0, 1 / Math.max(lanes, 1), 0, 0, 0, 1]
  const m = c0 > 0 ? mul3(sq, scale) : ([1, 0, 0, 0, 1, 0, 0, 0, 1] as Mat3)
  return {
    width: w,
    height: h,
    cols,
    lanes,
    span,
    frontCell: c0,
    horizonY: Math.min(top, yTop),
    m,
    inv: invert3(m),
    quad,
  }
}

const tmpL = { x: 0, y: 0 }
const tmpR = { x: 0, y: 0 }
/** Point du sol (X, Y en cases) -> écran ; s = taille d'une case à cette profondeur (px). */
export function projectPoint(v: BoardView, x: number, y: number, out: { x: number; y: number; s: number }): void {
  apply3(v.m, x, y, out)
  apply3(v.m, 0, y, tmpL)
  apply3(v.m, v.span, y, tmpR)
  out.s = (tmpR.x - tmpL.x) / v.span
}

/** Écran -> point du sol en cases. */
export function unprojectPoint(v: BoardView, sx: number, sy: number, out: { x: number; y: number }): void {
  apply3(v.inv, sx, sy, out)
}

const tmpU = { x: 0, y: 0 }
/** Case du sol sous le point écran (ou null hors grille). */
export function boardCellAt(v: BoardView, sx: number, sy: number): { lane: number; col: number } | null {
  if (!(v.frontCell > 0) || !Number.isFinite(sx) || !Number.isFinite(sy)) return null
  unprojectPoint(v, sx, sy, tmpU)
  const col = Math.floor(tmpU.x)
  const lane = Math.floor(tmpU.y)
  if (!Number.isFinite(col) || !Number.isFinite(lane)) return null
  if (col < 0 || col >= v.cols || lane < 0 || lane >= v.lanes) return null
  return { lane, col }
}
