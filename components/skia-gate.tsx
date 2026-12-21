import type { ReactNode } from 'react'

/** Android / iOS : Skia est déjà lié nativement. */
export function SkiaGate({ children }: { children: ReactNode }) {
  return children
}
