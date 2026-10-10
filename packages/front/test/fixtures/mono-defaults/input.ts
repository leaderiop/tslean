// T-CHK-14: a type parameter's default fills a parameter no call argument constrains.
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

// inference failure: the argument cannot be mapped, the default does not rescue the call
export function w<T = number>(x: T): T {
  return x
}
export const useW = (a: any): unknown => w(a)

// default and constraint
export function p<T extends string = "a">(): T[] {
  return []
}
export const useP = (): "a"[] => p()

// arrow generic
export const q = <T = number>(): T[] => []
export const useQ = (): number[] => q()

// a defaulted parameter nothing constrains and no default: still refused
export function bare<T>(): T[] {
  return []
}
export const useBare = (): number[] => bare()

// inference through a structure beats the default (the panic sweep: a faulted structural read must not leave the parameter to its default)
export function el<T = string>(xs: T[]): T[] {
  return xs
}
export const useEl = (xs: number[]): number[] => el(xs)
export function un<T = string>(x: T | undefined): T[] {
  return []
}
export const useUn = (x: number | undefined): number[] => un(x)
export function pr<T = string>(r: { readonly v: T }): T[] {
  return []
}
export const usePr = (r: { readonly v: number }): number[] => pr(r)
export function au<T = string>(r: { readonly v: T }): T[] {
  return []
}
export const useAu = (r: { readonly v: number } | { readonly v: number; readonly w: string }): number[] => au(r)

// TypeScript infers the parameter from the CONTEXT of the call (`(): string[] => cr()` makes T string): the default (number) is not the instance
export function cr<T = number>(): T[] {
  return []
}
export const useCr = (): string[] => cr()

// the same inference gap with T absent from the return type: only the occurrence rule (not the call-type check) refuses it
export function au2<T = string>(r: { readonly v: T }): number {
  return 1
}
export const useAu2 = (r: { readonly v: number } | { readonly v: number; readonly w: string }): number => au2(r)

// a literal argument: the checker widens it (T = number) where the unifier keeps the literal, and the call-type check compares modulo literals
export const useMLit = (): [number, number[]] => m(1)

// a property NAMED like the type parameter is not an occurrence of it: T is inferable from nothing here, so the default is used
export function sh<T = string>(r: { readonly T: number }): T[] {
  return []
}
export const useSh = (): string[] => sh({ T: 1 })

// a spread argument may supply any parameter (here y, which TypeScript infers T from): no default
export function sp<T = string>(x: number, y?: T): number {
  return x
}
export const useSp = (p: [number, number]): number => sp(...p)

// a boolean literal argument: the checker widens it to boolean (T = boolean); the call-type check compares modulo the literals of every kind
export const useMBool = (): [boolean, boolean[]] => m(true)

// a default chain: each default is the binding of the one before it (V = U = T[] = number[])
export function chain<T = number, U = T[], V = U>(): V[] {
  return []
}
export const useChain = (): number[][] => chain()

// a context under which the call's type cannot be mapped (unknown[]): TypeScript's T there is unknown, never the default, so no instance
export function crU<T = number>(): T[] {
  return []
}
export const useCrU = (): unknown[] => crU()

// T reaches the supplied parameter only through a type query (`typeof b` is `{ v: T } | undefined`): TypeScript infers it from the argument
// (a union of records, which the unifier binds nothing from), so the default is not used even though T is not spelled in that parameter's type
export function tq<T = string>(a: typeof b, b?: { readonly v: T }): number {
  return a === undefined ? 0 : a.v
}
export const useTq = (r: { readonly v: number } | { readonly v: number; readonly w: string }): number => tq(r)

// a call BEFORE the declaration whose default names an earlier parameter, and a self-call inside it: the bindings the call's default was
// mapped under must not stay in force for the self-call (T there is still a type parameter, so the recursion is polymorphic and refused)
export const useLeak = (): number => leak(1, 2)
export function leak<T, U = T>(x: T, n: number): number {
  return n > 0 ? leak(x, n - 1) : 0
}
