type Fn = (n: number) => number
export const ON = true
// Read through a lambda body (a value read at call time, so legal before C1's declaration), and C1 names a function: C2 is
// reached from the function transitively although it comes first in the source.
export const C2: ReadonlyArray<Fn> = [(n) => (C1 === undefined ? n : C1(n))]
export const Z = 5
export const Y = 6
export function f(n: number): number {
  return n + Z
}
export function h(n: number): number {
  return n + Y
}
export const C1: Fn | undefined = ON ? f : undefined
export const useC2 = (n: number): number => {
  const g = C2[0]
  return g === undefined ? -1 : g(n)
}
