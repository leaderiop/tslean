// `EARLY` calls `viaLater`, which calls the arrow function `later`, not yet initialised: a ReferenceError at load.
export const EARLY: number = viaLater(1)
export function viaLater(n: number): number {
  return later(n)
}
export const later = (n: number): number => n + 1
