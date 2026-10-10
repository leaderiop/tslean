// T-CHK-14 control: each default is swapped for another type while the wrapper still declares the right one (TypeScript rejects it; the front end does not type-check). A probe that sees the wrong binding rejects the emitted Lean.
export function f<T = number>(): T[] {
  return []
}
export const useF = (): string[] => f()

export function m<T, U = string>(x: T): [T, U[]] {
  return [x, []]
}
export const useM = (n: number): [number, number[]] => m(n)
