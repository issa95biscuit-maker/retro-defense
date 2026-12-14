/** Adresse raccourcie : 4 premiers … 4 derniers caractères (« n/d » si absente). */
export function ellipsify(a: string | null | undefined): string {
  if (!a) return 'n/d'
  return a.length > 10 ? a.slice(0, 4) + '…' + a.slice(-4) : a
}
