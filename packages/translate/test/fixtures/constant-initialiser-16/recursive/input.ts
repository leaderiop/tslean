// Hoisting does not make a recursive function a value: Lean does not reduce a `partial_fixpoint`.
export const C: number = fact(5)
export function fact(n: number): number {
  return n <= 1 ? 1 : n * fact(n - 1)
}
