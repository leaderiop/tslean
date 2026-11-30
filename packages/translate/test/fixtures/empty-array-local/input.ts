// T-BLT-35 (C03.44): an empty array literal bound to a typed local. The declared element type is the only source of
// the list's element type; the emitted literal must carry it for Lean to elaborate the reads below.

// the task's program
export function plainEmpty(n: number): number {
  const xs: number[] = []
  return n + xs.length
}

// a string element type, read twice
export function stringEmpty(s: string): number {
  const xs: string[] = []
  return xs.length + s.length + xs.length
}

// a nested empty literal: the outer list's element type is itself a list
export function nestedEmpty(n: number): number {
  const xss: number[][] = [[]]
  return n + xss.length
}

// the generic local of a monomorphized instance (T := string, T := boolean)
export function genericEmpty<T>(n: number, _x: T): number {
  const xs: T[] = []
  return n + xs.length
}
export const useGenericString = (n: number): number => genericEmpty(n, "s")
export const useGenericBool = (n: number): number => genericEmpty(n, true)

// the element type matters downstream: the empty local is concatenated with a number list
export function spreadEmpty(n: number): number {
  const xs: number[] = []
  const ys: number[] = [...xs, n]
  return ys.length + n
}

// T-FLOW-35 (C01.29): an empty array literal under an optional or nullable contextual type is typed by the
// non-nullish constituent (`List JsNum`) and lands through the one conversion point as `some …`, like `[n]` does.

// a `| undefined` local
export function optUndefEmpty(n: number): number {
  const xs: number[] | undefined = []
  return xs === undefined ? -1 : n + xs.length
}

// a `| null` local
export function optNullEmpty(n: number): number {
  const xs: number[] | null = []
  return xs === null ? -1 : n + xs.length
}

// an ambiguous context: the non-nullish part is not one list type, so the literal is refused located (TSL-E116),
// never typed by a silent pick of a constituent
export function optAmbiguousEmpty(n: number): number {
  const xs: number[] | string[] | undefined = []
  return xs === undefined ? -1 : n + xs.length
}

// the non-empty control: `[n]` is typed `number[]` by the checker and keeps its `some`
export function optUndefOne(n: number): number {
  const xs: number[] | undefined = [n]
  return xs === undefined ? -1 : n + xs.length
}

// a conditional arm: the `[]` arm gets the optional contextual type, the `[n]` arm the list type
export function optCondEmpty(n: number): number {
  const ys: number[] | undefined = n > 10 ? [] : [n]
  return ys === undefined ? -1 : n + ys.length
}

// an optional return type
export const optReturnEmpty = (_n: number): number[] | undefined => []
export function useOptReturn(n: number): number {
  const r = optReturnEmpty(n)
  return r === undefined ? -1 : n + r.length
}

// an optional parameter
export function countOpt(n: number, xs?: number[]): number {
  return xs === undefined ? -1 : n + xs.length
}
export const useOptParam = (n: number): number => countOpt(n, [])

// an optional record field (a regression guard: it already elaborated after T-BLT-35)
export interface OptBox {
  readonly xs?: number[]
}
export function useOptField(n: number): number {
  const b: OptBox = { xs: [] }
  return b.xs === undefined ? -1 : n + b.xs.length
}
