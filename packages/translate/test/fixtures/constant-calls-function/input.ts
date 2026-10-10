type Fn = (n: number) => number
type Point = { readonly x: number; readonly y: number }

export const FACTOR = 3
export const PLAIN = 5

export const dbl = (n: number): number => n * 2
export const inc = (n: number): number => n + 1
export const apply = (f: Fn, n: number): number => f(n)
export const half = (n: number): number => n / 2
export const tag = (s: string): string => s + "!"
export const pair = (a: number, b: number): Point => ({ x: a, y: b })
export const range3 = (n: number): ReadonlyArray<number> => [n, n + 1, n + 2]
export const maybe = (on: boolean, n: number): number | undefined => (on ? n : undefined)
export const bigger = (a: number, b: number): boolean => a > b
export const sumPoint = (p: Point): number => p.x + p.y
export const clamp = (n: number): number => (n < 0 ? 0 : n > 10 ? 10 : n)

export function sumList(xs: ReadonlyArray<number>): number {
  let total = 0
  for (const x of xs) {
    total = total + x
  }
  return total
}
export function sumSet(xs: ReadonlySet<number>): number {
  let total = 0
  for (const x of xs) {
    total = total + x
  }
  return total
}
export function nested(xs: ReadonlyArray<number>): number {
  let total = 0
  for (const x of xs) {
    for (const y of xs) {
      total = total + x * y
    }
  }
  return total
}
export function firstAbove(xs: ReadonlyArray<number>, floor: number): number {
  for (const x of xs) {
    if (x > floor) {
      return x
    }
  }
  return -1
}

// a constant that CALLS a module function
export const CALLED: number = dbl(21)
// a call with a function argument
export const APPLIED: number = apply(inc, 41)
export const APPLIED_LAMBDA: number = apply((n) => n * FACTOR, 7)
// a chain through another constant (read as an argument and as an operand)
export const CHAINED: number = dbl(CALLED) + 1
export const VIA_CHAIN: number = apply(dbl, CHAINED)
// the other value shapes
export const HALVED: number = half(PLAIN)
export const LABEL: string = tag("id")
export const ORIGIN: Point = pair(1, 2)
export const RANGE: ReadonlyArray<number> = range3(PLAIN)
export const SOME: number | undefined = maybe(true, 9)
export const NONE: number | undefined = maybe(false, 9)
export const ORDER: boolean = bigger(CALLED, PLAIN)
export const TOTAL: number = sumPoint(ORIGIN)
export const CLAMPED: number = clamp(CALLED)
// a callee with a `for…of` loop (Lean evaluates it; a `while` loop it does not)
export const SUM_LIST: number = sumList([1, 2, 3])
export const SUM_SET: number = sumSet(new Set([1, 2, 2]))
export const NESTED: number = nested([1, 2, 3])
export const FIRST_ABOVE: number = firstAbove([1, 2, 3], 1)
// arithmetic on constants is the same class: total, pure
export const TWICE: number = PLAIN * 2
export const SUM: number = CALLED + APPLIED

// a function that reads a constant that was a call
export const useCalled = (n: number): number => n + CALLED
export const useChain = (n: number): number => apply(dbl, n) + VIA_CHAIN
