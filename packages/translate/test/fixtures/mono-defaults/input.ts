// T-CHK-14 (Node-vs-Lean copy of the front fixture's accepted rows): a type parameter's default fills a parameter no call argument constrains.
// One declaration (and one wrapper that fixes the call's type) per row of the task's table.

// string default
export function f<T = string>(): T[] {
  return []
}
export const useF = (): string[] => f()

// number default: T appears only in the result
export function g<T = number>(n: number): T | undefined {
  return n > 100 ? undefined : undefined
}
export const useG = (): number | undefined => g(4)

// union default
export function h<T = "a" | "b">(): T[] {
  return []
}
export const useH = (): ("a" | "b")[] => h()

// object default
export function k<T = { readonly a: number }>(): T[] {
  return []
}
export const useK = (): { readonly a: number }[] => k()

// the same field name at another type is another record (T-CHK-11): the two defaults must not merge
export function k2<T = { readonly a: string }>(): T[] {
  return []
}
export const useK2 = (): { readonly a: string }[] => k2()

// dependent default: U is T's binding
export function m<T, U = T>(x: T): [T, U[]] {
  return [x, []]
}
export const useM = (n: number): [number, number[]] => m(n)

// dependent default that mentions the earlier parameter inside a larger type
export function mArr<T, U = T[]>(x: T): [T, U[]] {
  return [x, []]
}
export const useMArr = (n: number): [number, number[][]] => mArr(n)

// a second dependent-default instance (U explicit), for the control swap in the test
export const useMStr = (n: number): [number, string[]] => m<number, string>(n)

// explicit argument, the default unused
export const useFNumber = (): number[] => f<number>()

// explicit prefix: the remaining parameter takes its default (TypeScript does not infer it)
export function pre<T, U = string>(x: T): [T, U[]] {
  return [x, []]
}
export const usePre = (): [number, string[]] => pre<number>(5)

// inference beats the default
export function d<T = number>(x: T): T {
  return x
}
export const useDInferred = (): string => d("x")

// default and constraint
export function p<T extends string = "a">(): T[] {
  return []
}
export const useP = (): "a"[] => p()

// arrow generic
export const q = <T = number>(): T[] => []
export const useQ = (): number[] => q()

// inference through a structure beats the default (the panic sweep: a faulted structural read must not leave the parameter to its default)
export function el<T = string>(xs: T[]): T[] {
  return xs
}
export const useEl = (xs: number[]): number[] => el(xs)
export function pr<T = string>(r: { readonly v: T }): T[] {
  return []
}
export const usePr = (r: { readonly v: number }): number[] => pr(r)
