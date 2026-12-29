/** T-P6-283: object literals whose spread literals give a field again. */
type R = { readonly a: number; readonly b: boolean }
type P = { readonly a?: number; readonly b?: boolean }
type K = { readonly a: number; readonly kids: readonly number[] }
type A = { readonly a: number }
type T = { readonly s: string; readonly a: number }
type Und = { readonly a?: number | undefined; readonly b: boolean }
type VA = { readonly k: "a"; readonly n: number }
type VB = { readonly k: "b"; readonly n: number }
type V = VA | VB

const B = "b"
const NAMES = { b: "b" } as const
enum E { B = "b" }

function boom(n: number, at: number): number {
  if (n === at) throw `boom ${at}`
  return n
}
function text(n: number): string {
  if (n === 1) throw `text ${n}`
  return "x"
}

export function nested(o: R, x: boolean): R { return { ...{ ...o, b: x }, b: !x } }
export function beside(o: R, x: boolean): R { return { ...o, ...{ b: x }, ...{ b: !x } } }
export function thrice(o: R, x: boolean): R { return { ...o, ...{ b: x }, ...{ b: !x }, ...{ b: x } } }
export function deep(o: R, x: boolean): R { return { ...{ ...{ ...o, b: x }, b: !x }, b: x } }
export function around(n: number, x: boolean): R { const o: R = { a: n, b: x }; return { ...{ b: x }, ...o, b: !x } }
export function aroundAbsent(o: A, x: boolean): R { return { ...{ b: x }, ...o, b: !x } }
export function before(n: number, x: boolean): R { const o: A = { a: n }; return { ...{ b: x }, ...{ b: !x }, ...o } }
export function noSpread(n: number, x: boolean): R { return { ...{ a: n, b: x }, b: !x } }
export function noSpreadBeside(n: number, x: boolean): R { return { ...{ a: n, b: x }, ...{ b: !x } } }
export function merged(o: R, n: number, x: boolean): R { const p: P = { a: n }; return { ...o, ...p, ...{ b: x }, b: !x } }
export function mergedAround(n: number, x: boolean): R { const p: P = { b: x }; return { ...{ b: x }, ...p, a: n, ...{ b: !x } } }
export function branch(o: R, x: boolean): R { return { ...o, ...(x ? { b: false } : {}), ...{ b: x }, b: !x } }
export function inBranch(o: R, x: boolean): R { return { ...o, ...(x ? { ...{ b: x }, b: !x } : {}) } }
export function computed(o: R, x: boolean): R { return { ...o, ...{ [B]: x }, b: !x } }
export function computedLast(o: R, x: boolean): R { return { ...o, ...{ b: x }, [NAMES.b]: !x } }
export function computedPlain(n: number, x: boolean): R { return { ...{ a: n, [B]: x }, [E.B]: !x } }
export function undef(o: Und, x: boolean): Und { return { ...o, ...{ b: x }, b: !x } }
export function reassigned(o: R, x: boolean): R { let r = o; r = { ...r, ...{ b: x }, b: !x }; return r }
export function otherType(o: R, x: string): R { return { ...o, ...{ b: x }, b: x === "x" } }
export function otherTypePlain(n: number, x: string): R { return { ...{ a: n, b: x }, b: x === "x" } }
export function otherTypeInBranches(o: R, x: string, c: boolean): R { return { ...o, ...{ b: x }, ...(c ? { b: x === "x" } : { b: c }) } }
export function oneBranch(o: R, x: boolean, c: boolean): R { return { ...o, ...{ b: x }, ...(c ? { b: !x } : { a: 1 }) } }
export function spreadBetween(n: number, x: boolean): R { const p: P = { b: x }; return { ...{ a: n, b: !x }, ...p, a: 5 } }
export function fails(o: R, n: number): R { return { ...o, ...{ a: boom(n, 1) }, a: 7 } }
export function failsUndef(o: Und, n: number): Und { return { ...o, ...{ a: boom(n, 1) }, a: 7 } }
export function failsInOrder(o: T, n: number): T { return { ...o, ...{ a: boom(n, 1) }, ...{ s: text(boom(n, 2) + 10) }, a: boom(n, 3) } }
export function orderKept(o: T, n: number, x: number): T { return { ...o, ...{ a: x }, s: text(n), ...{ a: boom(n, 1) } } }
export function failsBefore(n: number): R { const o: A = { a: n }; return { ...{ b: boom(n, 1) === 1 }, ...o, b: n === 2 } }
export function failsPlain(n: number): R { return { ...{ a: boom(n, 1), b: true }, a: boom(n, 2) } }
export function tag(n: number): V { return { ...{ k: "a" as const, n }, k: "b" } }
export function tagOver(v: VA): V { return { ...v, ...{ k: "a" as const }, k: "b" } }
export function list(o: R, n: number): { readonly xs: readonly number[]; readonly r: R } { return { ...{ xs: [n], r: o }, xs: [n, n] } }
export function dict(n: number): Record<string, number> { return { ...{ a: boom(n, 1), b: 2 }, a: 3 } }
export function dictKept(n: number): Record<string, number> { return { ...{ a: n, b: 2 }, a: 3 } }
export function failsInBranch(o: R, n: number, c: boolean): R { return { ...o, ...(c ? { ...{ a: boom(n, 1) }, a: 7 } : {}) } }
export function failsAfterBranch(o: R, n: number, c: boolean): R { return { ...o, ...(c ? { a: boom(n, 1) } : {}), a: 7 } }
export function json(n: number): string { return JSON.stringify({ ...{ b: n, a: 2 }, b: 3 }) }
export function jsonBeside(n: number): string { return JSON.stringify({ ...{ b: n }, ...{ c: 1 }, a: 2 }) }
export function otherTypeKept(n: number, x: string): R { return { ...{ b: x, a: boom(n, 1) }, b: boom(n, 2) === 3 } }
export function swapped(n: number, x: number): T { return { ...{ a: x, s: text(n) }, a: boom(n, 1) } }
export function inField(o: R, x: boolean): { readonly r: R } { return { r: { ...o, ...{ b: x }, b: !x } } }
export function dictPlaces(n: number, m: number): Record<string, number> { return { ...{ a: boom(n, 1), b: boom(m, 1) }, ...{ c: 1, a: boom(n, 2) }, b: 3 } }
export function joinedInBranch(o: R, x: boolean): R { return { ...o, ...(x ? { ...{ a: 1 }, b: false } : {}) } }
export function otherTypeInElse(o: R, x: string, c: boolean): R { return { ...o, ...(c ? { a: 1 } : { b: x }), b: x === "x" } }
export function replacedByCall(n: number): R { return { ...{ a: 1, b: true }, a: boom(n, 1) } }
export function replacedBeforeCall(n: number, x: number): T { return { ...{ a: 1, s: text(n) }, a: x } }
export function dictFirstPlaces(n: number): Record<string, number> { return { ...{ c: 1, a: boom(n, 1) }, ...{ a: 2, c: 3 } } }
export function joinedInElse(o: R, x: boolean): R { return { ...o, ...(x ? {} : { ...{ a: 1 }, b: false }) } }
/** The empty list has no type of its own, so the literal is the record its place demands. */
export function failsDemanded(o: K, n: number): K { return { ...o, kids: [], ...{ a: boom(n, 1) }, a: 7 } }
/** What holds a merge keeps its own type. */
export function failsHeld(o: R, n: number): number { const h = { r: { ...o, ...{ a: boom(n, 1) }, a: 7 } }; return h.r.a }
/** The same where the place of the holder is wider than the literal. */
export function failsHeldWider(o: R, n: number): { readonly r: P } { return { r: { ...o, ...{ a: boom(n, 1) }, a: 7 } } }
