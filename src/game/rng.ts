/** Seeded RNG (mulberry32). The only state is one uint32, stored in GameState.rngState. */

const MULBERRY_INCREMENT = 0x6d2b79f5
const UINT32_RANGE = 4294967296

/** Returns [value in [0,1[, next rng state]. Pure. */
export function nextRandom(rngState: number): [number, number] {
  const s = (rngState + MULBERRY_INCREMENT) >>> 0
  let t = s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE, s]
}

/** Normalizes any number into a valid uint32 seed. */
export function toSeed(seed: number): number {
  return Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 0
}

/** In-place variant (no allocation): advances holder.rngState and returns a value in [0,1[. Same sequence as nextRandom. */
export function randomStep(holder: { rngState: number }): number {
  holder.rngState = (holder.rngState + MULBERRY_INCREMENT) >>> 0
  let t = holder.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE
}
