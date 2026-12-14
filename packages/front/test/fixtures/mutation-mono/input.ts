// T-P2-148: one generic per planner rule of packages/front/src/mono.ts, each called from a wrapper whose types fix the tuple.
import { imp } from "./other.ts"

// Instances are sorted by name, whatever the call order.
export function srt<T>(x: T): T {
  return x
}
export const useSrtS = (s: string): string => srt(s)
export const useSrtN = (n: number): number => srt(n)
export const useSrtB = (b: boolean): boolean => srt(b)

// An arrow and a function expression bound to a const are generics named by the const.
export const arw = <T,>(x: T): T => x
export const fex = function <T>(x: T): T {
  return x
}
export const useArwFex = (n: number): number => arw(n) + fex(n)

// An imported generic is planned in its own module.
export const useImp = (s: string): string => imp(s)

// Three distinct tuples: refused under a cap of 2, instantiated under a cap of 3.
export function wide<T>(x: T): T {
  return x
}
export const useWideN = (n: number): number => wide(n)
export const useWideS = (s: string): string => wide(s)
export const useWideB = (b: boolean): boolean => wide(b)

// A self-call whose tuple still names T is polymorphic recursion.
export function poly<T>(x: T): T {
  return poly<[T]>([x])[0]
}

// The same self-call from a nested function is not a self-call of the generic: no recursion refusal, only no tuple.
export function outer<T>(x: T): number {
  const inner = (): number => {
    outer<[T]>([x])
    return 0
  }
  return inner()
}

// An instance named like a value declaration of the module (a class, an enum, a pattern binding past an omitted element).
export function cl<T>(x: T): T {
  return x
}
export class cl__str {}
export const useCl = (s: string): string => cl(s)

export function en<T>(x: T): T {
  return x
}
export enum en__num {
  A,
}
export const useEn = (n: number): number => en(n)

export function ds<T>(x: T): T {
  return x
}
export const [, ds__bool] = [0, 1]
export const useDs = (b: boolean): boolean => ds(b)

// An explicit prefix of the type arguments: the rest take their defaults.
export function two<T, U = string>(x: T, y?: U): T {
  return y === undefined ? x : x
}
export const useTwo = (n: number): number => two<number>(n)

// A default that names an earlier parameter is that parameter's binding.
export function dflt<T, U = T[]>(x: T, y?: U): number {
  return y === undefined ? 0 : 1
}
export const useDflt = (n: number): number => dflt(n)

// No argument and no default: no tuple, the reason names T.
export function nothing<T>(): T[] {
  return []
}
export const useNothing = (): number => nothing().length

// Literal arguments: the merge keeps the primitive candidate.
export function pair<T>(a: T, b: T): T {
  return a === b ? a : b
}
export const usePair = (n: number): number => pair(n, 0)

// A `this` parameter is not a value parameter.
export function th<T>(this: void, x: T): T {
  return x
}
export const useTh = (s: string): string => th(s)

// Non-generic callees are never planned: a function declaration, an arrow, and a variable with no initializer.
export function plain(x: number): number {
  return x
}
export const plainArrow = (x: number): number => x
export let later: number | undefined
export const usePlain = (n: number): number => plain(n) + plainArrow(n)

// A generic called with no tuple from another generic's body is not polymorphic recursion.
export function caller<T>(x: T): number {
  return x === undefined ? nothing().length : 0
}
export const useCaller = (n: number): number => caller(n)

// Self-calls from a nested function declaration or function expression are not self-calls of the generic.
export function outerDecl<T>(x: T): number {
  function inner(): number {
    outerDecl<[T]>([x])
    return 0
  }
  return inner()
}
export function outerExpr<T>(x: T): number {
  const inner = function (): number {
    outerExpr<[T]>([x])
    return 0
  }
  return inner()
}

// A polymorphically recursive generic with a resolvable outside call still gets no instance.
export const usePoly = (n: number): number => poly(n)

// The first clash is the one named.
export const cl__num = 0
export const useCl2 = (n: number): number => cl(n)
