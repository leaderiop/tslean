// One statement declares both, and the arrow is on the right of the constant that needs it.
export const C: number = true ? viaF(1) : 0, f = (n: number): number => n + 1
export function viaF(n: number): number {
  return f(n)
}
