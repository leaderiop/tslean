// T-P2-55 review: a module whose Lean namespace component is `List` (see option.ts).
export const L = 100
export function map(f: (x: number) => number, xs: readonly number[]): number {
  return xs.length + f(0)
}
export function filterMap(f: (x: number) => number, xs: readonly number[]): number {
  return xs.length + f(1)
}
