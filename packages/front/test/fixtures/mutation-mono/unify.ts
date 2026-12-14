// T-P2-148: structural unification limits and paths of packages/front/src/mono.ts (unifyAgainst).
export interface Box<T> {
  readonly v: T
}

// The walk binds T at the depth of its type-argument nesting: 16 levels resolve, 17 exceed UNIFY_MAX_DEPTH and refuse.
export function d16<T>(x: Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<T>>>>>>>>>>>>>>>>): number {
  return x === undefined ? 0 : 1
}
export const useD16 = (x: Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<number>>>>>>>>>>>>>>>>): number => d16(x)
export function d17<T>(x: Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<T>>>>>>>>>>>>>>>>>): number {
  return x === undefined ? 0 : 1
}
export const useD17 = (x: Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<Box<number>>>>>>>>>>>>>>>>>): number => d17(x)

// A record formal binds through its properties, the ones the actual has by name.
export function rec<T>(r: { readonly a: T; readonly b: string }): T {
  return r.a
}
export const useRec = (r: { readonly a: boolean; readonly b: string }): boolean => rec(r)

// A formal union with a nullish member: an array argument binds T through the member that names T.
export function arrOr<T>(x: T[] | undefined): number {
  return x === undefined ? 0 : x.length
}
export const useArrOr = (x: string[]): number => arrOr(x)

// A formal union of T and T's array: a plain argument binds T through the member T itself.
export function either<T>(x: T | readonly T[]): number {
  return Array.isArray(x) ? 0 : 1
}
export const useEither = (x: number): number => either(x)
