// T-CHK-14: counter-fixtures for the `certain` wraps of mono.ts that a lost read could turn into an accepted instance.
// Each declaration is refused (or instantiated one way) when every read succeeds; a read that is lost without a panic
// (`certain` removed) would accept it another way. Named kills in lower-panic.test.ts pin the read of each.

// A. Conflicting candidates. TypeScript infers the supertype ({ a }) where the planner refuses (two distinct candidates):
// a lost read of ONE argument's structure leaves a lone candidate and the planner would accept the subtype's record.
export function twoArr<T>(a: T[], b: T[]): T[] {
  return a
}
export const useTwoArr = (x: { readonly a: number; readonly b: number }[], y: { readonly a: number }[]): number => twoArr(x, y).length

export function twoRec<T>(a: { readonly v: T }, b: { readonly v: T }): T {
  return a.v
}
export const useTwoRec = (x: { readonly v: { readonly a: number; readonly b: number } }, y: { readonly v: { readonly a: number } }): number => twoRec(x, y).a

// B. A generic whose type parameter occurs nowhere in its signature: it is instantiated (T takes its default), not lowered as an
// ordinary function. A generic declaration that is not collected would be lowered plain.
export function lone<T = string>(n: number): number {
  return n
}
export const useLone = (n: number): number => lone(n)

export const lone2 = <T = string>(n: number): number => n
export const useLone2 = (n: number): number => lone2(n)

// C. T-P6-327: a self-call with the type arguments exchanged, in a generic with a conditional type in a parameter only. The checker resolves that type
// for the calls from outside, so the self-call is refused; a lost parameter list hides the conditional type and makes the instance.
type Kind<T> = T extends string ? "text" : "other"
export function turned<A, B>(a: A, b: B, kindA: Kind<A>, kindB: Kind<B>, n: number): number {
  return n <= 0 ? 0 : turned(b, a, kindB, kindA, n - 1)
}
export const useTurned = (s: string, n: number): number => turned(s, n, "text", "other", n)
export const useTurnedBack = (n: number, s: string): number => turned(n, s, "other", "text", n)
