/** Formatage : une valeur absente s'affiche « n/d », jamais 0. */
export function fmtPct(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(2)} %` : 'n/d'
}
export function fmtUsd(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'n/d'
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} Md$`
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)} M$`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)} k$`
  return `${v.toFixed(2)} $`
}
