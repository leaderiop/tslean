// The types of a program that TypeScript takes for one with those of `user.ts` (T-P6-333).
export interface Tree { readonly v: number; readonly kids: readonly Tree[] }
export type Expr = { readonly k: "lit"; readonly n: number } | { readonly k: "neg"; readonly e: Expr }
/** The same type as `Expr`: its variants stand in another order, and one step of it is written out. */
export type Term = { readonly k: "neg"; readonly e: Expr } | { readonly k: "lit"; readonly n: number }
export interface Link<T> { readonly value: T; readonly next: Link<T> | null }
export interface Numbers { readonly next: Numbers | null; readonly value: number }
/** Two records that hold each other. */
export interface Even { readonly n: number; readonly odd: Odd | null }
export interface Odd { readonly n: number; readonly even: Even | null }
/** Of the same fields as `Tree`, and another type. */
export interface Bush { readonly v: string; readonly kids: readonly Bush[] }
/** Of the same fields as `Same`: what tells them apart is one step further, in `Far`. */
export interface Near { readonly m: number; readonly next: Far | null }
export interface Far { readonly m: number; readonly next: Near | null; readonly last: boolean }
export interface Same { readonly m: number; readonly next: Same | null }

export const leaf = (n: number): Tree => ({ v: n, kids: [] })
export const tree = (n: number): Tree => ({ v: n, kids: [leaf(n + 1), leaf(n + 2)] })
export function lit(n: number): Expr { return { k: "lit", n } }
export function neg(e: Expr): Expr { return { k: "neg", e } }
export function valueOf(e: Expr): number { return e.k === "lit" ? e.n : 0 - valueOf(e.e) }
export function termOf(e: Expr): Term { return e }
export function linked(n: number): Link<number> { return { value: n, next: { value: n + 1, next: null } } }
export function numbers(n: number): Numbers { return linked(n) }
export function even(n: number): Even { return { n, odd: { n: n + 1, even: { n: n + 2, odd: null } } } }

// What holds a recursive type, unnamed.
export function hold(n: number): { readonly tree: Tree; readonly at: number } { return { tree: tree(n), at: n } }
export function holds(n: number): readonly { readonly tree: Tree; readonly at: number }[] { return [hold(n), hold(n + 1)] }
export function pick(n: number): Tree | string { return n > 1 ? tree(n) : "none" }
export function picks(n: number): readonly (Tree | string)[] { return [pick(n), pick(n + 1)] }
export function bush(n: number): Bush { return { v: n > 1 ? "many" : "few", kids: [] } }
/** No declaration names this type, so its record leaves the constant out; `Marked` of `user.ts` is the same type and keeps it. */
export function marked(n: number): { readonly mark: "yes"; readonly n: number } { return { mark: "yes", n } }
