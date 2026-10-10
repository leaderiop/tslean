type Fn = (n: number) => number

export const PURE = 3
export const LIST: ReadonlyArray<number> = [1, 2]

export function fact(n: number): number {
  return n <= 1 ? 1 : n * fact(n - 1)
}
export function sumTo(n: number): number {
  let total = 0
  let i = 0
  while (i <= n) {
    total = total + i
    i = i + 1
  }
  return total
}
export function isEven(n: number): boolean {
  return n === 0 ? true : isOdd(n - 1)
}
export function isOdd(n: number): boolean {
  return n === 0 ? false : isEven(n - 1)
}
export const apply = (f: Fn, n: number): number => f(n)
export const floorHalf = (n: number): number => Math.floor(n / 2)
export const adder = (k: number): Fn => (n) => n + k
export function mayThrow(n: number): number {
  if (n > 0) {
    throw 7
  }
  return n
}
export function viaMayThrow(n: number): number {
  return mayThrow(n) + 1
}

// total and pure at runtime, refused as a constant for the reason named in each detail
export const FACT: number = fact(5)
export const SUMMED: number = sumTo(4)
export const FLOORED: number = floorHalf(7)
export const ADDER: Fn = adder(2)
// mutual recursion (a group of two: not reduced by Lean either)
export const MUTUAL: boolean = isEven(4)
export const SAFE: number = mayThrow(0)
export const SAFE_VIA: number = viaMayThrow(0)
// A hoisted function declared AFTER the constant is fine in JavaScript and refused here (the TSIR does not tell it from a `const`)
export const HOISTED: number = later(1)
export function later(n: number): number {
  return n + 1
}

export const useFact = (n: number): number => n + FACT
export const useLater = (n: number): number => n + HOISTED

// a loop in a lambda of the initialiser itself
export const LOOP_LAMBDA: number = apply((n) => {
  let t = 0
  while (t < n) {
    t = t + 1
  }
  return t
}, 3)
// a function-typed record field read by the initialiser (the error type of the constant is fixed to TslValue)
type Holder = { readonly run: Fn }
export const HOLDER: Holder = { run: (n) => n + 1 }
export const VIA_FIELD: number = apply(HOLDER.run, 3)
// a callee that meets the field (its error type is fixed to TslValue, so it composes with no `Empty` run)
export const callField = (n: number): number => apply(HOLDER.run, n)
export const VIA_CALLEE: number = callField(3)
