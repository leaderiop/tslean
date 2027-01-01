// `viaLater` is hoisted, but the arrow `later` it calls is not initialised when `EARLY` runs.
export const EARLY: number = true ? viaLater(1) : 0
export function viaLater(n: number): number {
  return later(n)
}
export const later = (n: number): number => n + 1
