import { twice } from "./b.ts"
export type P0 = readonly [number, string]
export type P1 = readonly [P0, P0, P0]
export type P2 = readonly [P1, P1, P1]
export type P3 = readonly [P2, P2, P2]
export type P4 = readonly [P3, P3, P3]
export interface A { readonly n: number; readonly deep: P4 | null; readonly next: A | null }
export type W1 = readonly [A, A, A]
export type W2 = readonly [W1, W1, W1]
export type W3 = readonly [W2, W2, W2]
export interface Tail { readonly rest: readonly Tail[]; readonly deep: P3 | null; readonly wide: W3 | null }
export function depthA(a: A): number { return a.next === null ? a.n : twice(a.n) + depthA(a.next) }
