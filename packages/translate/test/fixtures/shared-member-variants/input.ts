// T-P2-82: two unions declared with a structurally identical member. A value
// of either union narrowed to that member is the variant record of its OWN
// union, whichever union is declared first.

// String tags: S declared before N (the probe of the task).
export type S = { _tag: "A"; data: number } | { _tag: "B"; error: string }
export function sData(u: S): number { return u._tag === "A" ? u.data : -1 }
export type N = { _tag: "A"; data: number } | { _tag: "B"; error: string; note?: string }
export function nData(u: N): number { return u._tag === "A" ? u.data : -1 }
export function nError(u: N): string { return u._tag === "B" ? u.error : "none" }

// String tags, the other order: the union with the optional field first.
export type M = { kind: "x"; v: number; extra?: number } | { kind: "y"; w: string }
export function mV(u: M): number { return u.kind === "x" ? u.v : 0 }
export type L = { kind: "x"; v: number } | { kind: "y"; w: string }
export function lV(u: L): number { return u.kind === "x" ? u.v : 0 }
export function lW(u: L): string { if (u.kind === "y") return u.w; return "" }

// Boolean tags: T declared before U.
export type T = { success: true; data: number } | { success: false; error: string }
export function tData(r: T): number { return r.success ? r.data : -1 }
export type U = { success: true; data: number } | { success: false; error: string; code: number }
export function uData(r: U): number { return r.success ? r.data : -1 }
export function uCode(r: U): number { return r.success === false ? r.code : 0 }

// Boolean tags, the other order.
export type V = { ok: true; value: number; scale: number } | { ok: false; reason: string }
export function vValue(r: V): number { return r.ok ? r.value + r.scale : 0 }
export type W = { ok: true; value: number; scale: number } | { ok: false; why: string }
export function wValue(r: W): number { if (!r.ok) return -1; return r.value * r.scale }

// Two unions with every member identical.
export type P = { tag: "p"; n: number } | { tag: "q"; s: string }
export type Q = { tag: "p"; n: number } | { tag: "q"; s: string }
export function pN(u: P): number { return u.tag === "p" ? u.n : 1 }
export function qN(u: Q): number { return u.tag === "p" ? u.n : 2 }
export function qS(u: Q): string { switch (u.tag) { case "q": return u.s; default: return "-" } }

// A literal built against the second union, and a narrowed member passed on.
export function mkN(n: number): N { return { _tag: "A", data: n } }
export function mkU(n: number): U { return { success: true, data: n } }
export function mkQ(n: number): Q { return { tag: "p", n } }
export function viaQ(u: Q): number { return u.tag === "p" ? qN(u) + u.n : qN(u) }
export function maybeQ(u: Q | undefined): number { return u === undefined ? -9 : u.tag === "p" ? u.n : 3 }
// An inline union of one member of `Q` and a fresh member of the other tag:
// its variants are `P`'s and `Q`'s, and only `Q` has one of its members.
export function mixQ(u: Extract<Q, { tag: "p" }> | { tag: "q"; s: string }): number { return u.tag === "p" ? u.n : 0 }
// An inline union of fresh members with exactly `N`'s variants is `N`, and its
// narrowed member is `N`'s variant (not `S`'s, of the same shape).
export function inlineN(u: { _tag: "A"; data: number } | { _tag: "B"; error: string; note?: string }): number { return u._tag === "A" ? u.data : 0 }
