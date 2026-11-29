// T-CHK-43: the monomorphization planner binds what TypeScript infers. One declaration per item of the task, each called from a
// wrapper whose own types fix what TypeScript inferred.

// (1) an argument whose type is a union is unified against the formal member by member: T = number from both members
export function au<T>(r: { readonly v: T }): T[] {
  return [r.v]
}
export const useAu = (r: { readonly kind: "a"; readonly v: number } | { readonly kind: "b"; readonly v: number; readonly w: string }): number[] => au(r)

// (2) `T | undefined` against `number | undefined`: the `undefined` members match, T = number
export function un<T>(x: T | undefined): T[] {
  return x === undefined ? [] : [x]
}
export const useUn = (x: number | undefined): number[] => un(x)

// (2) the same with `null`
export function nu<T>(x: T | null): T[] {
  return x === null ? [] : [x]
}
export const useNu = (x: string | null): string[] => nu(x)

// (2) several members left once `undefined` matched: the argument without its `undefined` (T = "a" | "b")
export function ue<T>(x: T | undefined): T[] {
  return x === undefined ? [] : [x]
}
export const useUe = (x: "a" | "b" | undefined): ("a" | "b")[] => ue(x)

// (2) several members left once a literal matched: TypeScript's T is `"b" | "c"`, a union the planner cannot build from the parts, so
// the call is refused (never one of the members)
export function ul<T extends string>(x: T | "a"): number {
  return x.length
}
export const useUl = (x: "a" | "b" | "c"): number => ul(x)

// (3) a literal candidate at top level is widened when T has no primitive constraint and T is not the return type itself
export function lw<T>(x: T): T[] {
  return [x]
}
export const useLwX = (): string[] => lw("x")
export const useLwY = (): string[] => lw("y")
export const useLwOne = (): number[] => lw(1)
export const useLwTrue = (): boolean[] => lw(true)

// (3) a primitive constraint keeps the literal (TypeScript infers "x")
export function lk<T extends string>(x: T): T[] {
  return [x]
}
export const useLk = (): "x"[] => lk("x")

// (3) T is the return type at top level: TypeScript keeps the literal ("x"), the instance is the literal one
export function idt<T>(x: T): T {
  return x
}
export const useIdt = (): "x" => idt("x")

// (3) a literal below the top level (a record field) is not widened by TypeScript: T = 1
export function fv<T>(r: { readonly v: T }): T[] {
  return [r.v]
}
export const useFv = (): 1[] => fv({ v: 1 } as const)

// (4) an `undefined` argument at `T | undefined` binds nothing when the constraint decides: T = string
export function g<T extends string>(p: T | undefined): number {
  return p === undefined ? 0 : p.length
}
export const useG = (): number => g(undefined)

// (4) ... and when another argument decides: T = number from `r` (a union of records, item 1)
export function h<T>(r: { readonly v: T }, q: T | undefined): number {
  return q === undefined ? 0 : 1
}
export const useH = (r: { readonly kind: "a"; readonly v: number } | { readonly kind: "b"; readonly v: number; readonly w: string }): number => h(r, undefined)

// (4) a `null` argument at `T | null` with another argument deciding: T = string
export function hn<T>(a: T, q: T | null): T[] {
  return q === null ? [a] : [a, q]
}
export const useHn = (): string[] => hn("s" as string, null)

// the occurrence rule of T-CHK-14 still refuses a default where the unifier binds nothing: T occurs in the return type of a callback,
// which TypeScript infers from (T = number) and the unifier does not walk
export function cb<T = string>(f: () => T): number {
  return 1
}
export const useCb = (): number => cb(() => 1)

// ... and where the parameter that reaches T is spelled only through a type query
export function cbq<T = string>(a: typeof b, b?: () => T): number {
  return a === undefined ? 0 : 1
}
export const useCbq = (): number => cbq(() => 1)
