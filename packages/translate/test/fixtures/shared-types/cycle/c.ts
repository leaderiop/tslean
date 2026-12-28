import type { A, P0, P1, P2, P3, P4, Tail, W1, W2, W3 } from "./a.ts"
import { depthA } from "./a.ts"
import { type Held, heldAt, tailAt } from "./b.ts"
const back = (x: P0): P0 => [x[0] * 2, x[1]]
const p0 = (n: number): P0 => [n, "x"]
const p1 = (n: number): P1 => [p0(n), p0(n + 1), p0(n + 2)]
const p2 = (n: number): P2 => [p1(n), p1(n + 2), p1(n + 4)]
const p3 = (n: number): P3 => [p2(n), p2(n + 6), p2(n + 12)]
const p4 = (n: number): P4 => [p3(n), p3(n + 18), p3(n + 36)]
const make = (n: number): A => ({ n, deep: n > 1 ? p4(n) : null, next: { n: 7, deep: null, next: { n: 2, deep: null, next: null } } })
const w1 = (n: number): W1 => [make(n), make(n + 1), make(n + 2)]
const w2 = (n: number): W2 => [w1(n), w1(n + 3), w1(n + 6)]
const w3 = (n: number): W3 => [w2(n), w2(n + 9), w2(n + 18)]
export function walk(n: number): number { const a = make(n); return depthA(a) + (a.deep === null ? 0 : a.deep[2][1][0][1][0]) }
export function called(n: number): number { const a = make(n); if (a.deep === null) return -1; return a.deep[1][0][2][2][0] }
export function other(n: number): number { const h: Held = { a: make(n), deep: p4(n), up: null }; return heldAt(h) }
export function tail(n: number): number { const t: Tail = { rest: [{ rest: [], deep: null, wide: null }], deep: p3(n), wide: w3(n) }; return tailAt(t) + t.rest.length + (t.deep === null ? 0 : t.deep[1][1][0][0]) }
