// T-OUT-19 (C10.16): a module function that uses a modelled, pure library call is a value when a constant calls it, as the
// same call written directly in the initialiser is.
export function half(n: number): number {
  return Math.floor(n / 2)
}
export const total = (xs: ReadonlyArray<number>): number => xs.reduce((a, x) => a + x, 0)
export const evens = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.filter((x) => x % 2 === 0)
export const anyAbove = (xs: ReadonlyArray<number>, k: number): boolean => xs.some((x) => x > k)
export const sorted = (xs: ReadonlyArray<number>): ReadonlyArray<number> => [...xs].sort((a, b) => a - b)
export const doubled = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((x) => x * 2)
export const biggest = (a: number, b: number): number => Math.max(a, Math.abs(b))
// through a second function
export const halfTotal = (xs: ReadonlyArray<number>): number => half(total(xs))

export const H: number = half(10)
export const T: number = total([1, 2, 3])
export const E: ReadonlyArray<number> = evens([1, 2, 3, 4])
export const S: boolean = anyAbove([1, 2, 3], 2)
export const NO: boolean = anyAbove([1, 2, 3], 5)
// `sort` is reduced by Lean only where it needs no merge (zero or one element, T-OUT-17's model): a longer list is refused, located
// (`library-impure`)
export const SORTED: ReadonlyArray<number> = sorted([4])
export const D: ReadonlyArray<number> = doubled([1, 2])
export const B: number = biggest(2, -7)
export const HT: number = halfTotal([2, 4, 6])
// the direct-call control: the same library call written in the initialiser
export const F: number = Math.floor(10 / 2)
