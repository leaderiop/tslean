import type { A, P4, Tail } from "./a.ts"
export interface Held { readonly a: A; readonly deep: P4 | null; readonly up: Held | null }
export function twice(n: number): number { return n * 2 }
export function heldAt(h: Held): number { return h.deep === null ? 0 : h.deep[2][2][2][1][0] + h.a.n }
export function tailAt(t: Tail): number { return t.wide === null ? 0 : t.wide[2][1][0].n }
