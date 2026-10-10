type Fn = (n: number) => number
export const ON = true
// A constant that names a function that reads the constant: Lean has no mutual definition of a value with a function.
export const CYCLE: Fn | undefined = ON ? cyc : undefined
export function cyc(n: number): number {
  return CYCLE === undefined ? n : n + 1
}
// A cycle through two constants and a function.
export const FIRST: Fn | undefined = ON ? viaSecond : undefined
export const SECOND: Fn | undefined = FIRST
export function viaSecond(n: number): number {
  return SECOND === undefined ? n : n + 2
}
// A constant that reads itself inside a lambda body (a value read at call time in Node, a self-reference Lean rejects).
export const SELFREF: ReadonlyArray<Fn> = [(n) => n + SELFREF.length]
// Independent of the cycles: still emitted.
export const FINE: Fn | undefined = ON ? fine : undefined
export function fine(n: number): number {
  return n + 3
}
export const useFine = (n: number): number => (FINE === undefined ? -1 : FINE(n))
