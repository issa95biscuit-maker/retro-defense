/**
 * Géométrie de la grille (PURE, testée) : position et taille des cases dans le canvas,
 * conversion d'un appui écran en case. 1 case = cell pixels. L'alien est à x (cases) => ox + x * cell.
 */
export interface GridLayout {
  ox: number
  oy: number
  cell: number
  cols: number
  lanes: number
  /** Taille du canvas. */
  width: number
  height: number
}

export function computeGridLayout(
  width: number,
  height: number,
  cols: number,
  lanes: number,
  spawnMarginCells: number,
): GridLayout {
  const w = Math.max(width, 0)
  const h = Math.max(height, 0)
  const cell = Math.max(Math.min(w / (cols + spawnMarginCells), h / lanes), 0)
  const used = cell * (cols + spawnMarginCells)
  return {
    ox: Math.max((w - used) / 2, 0),
    oy: Math.max((h - cell * lanes) / 2, 0),
    cell,
    cols,
    lanes,
    width: w,
    height: h,
  }
}

/** Case sous le point (x, y) du canvas, ou null hors grille. */
export function cellAt(l: GridLayout, x: number, y: number): { lane: number; col: number } | null {
  if (!(l.cell > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return null
  const col = Math.floor((x - l.ox) / l.cell)
  const lane = Math.floor((y - l.oy) / l.cell)
  if (col < 0 || col >= l.cols || lane < 0 || lane >= l.lanes) return null
  return { lane, col }
}

/** Centre écran d'une case (col peut être fractionnaire : x d'un alien). */
export function cellCenterX(l: GridLayout, x: number): number {
  return l.ox + x * l.cell
}
export function laneCenterY(l: GridLayout, lane: number): number {
  return l.oy + (lane + 0.5) * l.cell
}
