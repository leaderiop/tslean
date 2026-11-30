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
