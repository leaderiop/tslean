// T-P6-287: an object literal that spreads one of two literals is the record, or the member of a tagged union, its place demands.
// The checker gives `{ a: 1, ...(x ? { b: x } : { b: false }) }` a member for each side: `x` is `true` in the first.

export type R = { readonly a: number; readonly b: boolean }
export type Opt = { readonly a: number; readonly b?: boolean }
export type Wide = { readonly a: number; readonly b: boolean; readonly c?: number }
export type Holder = { readonly r: R; readonly rs: readonly R[] }
export type VA = { readonly k: "a"; readonly n: number }
export type V = VA | { readonly k: "b"; readonly n: number } | { readonly k: "c"; readonly n: number }
export type U = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export type B = { readonly ok: true; readonly n: number } | { readonly ok: false; readonly n: number }
export type LA = { readonly k: "a"; readonly n: number; readonly f: readonly number[] }
export type L = LA | { readonly k: "b"; readonly n: number; readonly f: readonly number[] }
export type S = { readonly k: "a"; readonly ks: readonly number[] } | { readonly k: "b"; readonly m: number }
export type H = { readonly k: "a"; readonly r: R } | { readonly k: "b"; readonly r: R }
export type W = { readonly k: "a"; readonly n: number; readonly m?: number } | { readonly k: "b"; readonly n: number; readonly m?: string } | { readonly k: "c" }

const take = (r: R): number => (r.b ? r.a : 0)
const positive = (n: number): number => { if (n <= 0) throw new Error("not positive"); return n }

// The position demands a record.
export function returned(x: boolean): R { return { a: 1, ...(x ? { b: x } : { b: false }) } }
export function overridden(n: number, x: boolean): R { return { ...(x ? { a: n, b: x } : { a: 1, b: false }), a: 2 } }
export function assigned(x: boolean): R { const r: R = { a: 1, ...(x ? { b: x } : { b: false }) }; return r }
export function reassigned(x: boolean): R { let r: R = { a: 0, b: true }; r = { a: 1, ...(x ? { b: x } : { b: false }) }; return r }
export function argument(x: boolean): number { return take({ a: 1, ...(x ? { b: x } : { b: false }) }) }
export function listed(x: boolean): readonly R[] { return [{ a: 1, ...(x ? { b: x } : { b: false }) }, { a: 2, b: true }] }
export function held(x: boolean): Holder { return { r: { a: 1, ...(x ? { b: x } : { b: false }) }, rs: [{ a: 2, ...(x ? { b: x } : { b: false }) }] } }
export function arrow(x: boolean): R { const f = (y: boolean): R => ({ a: 1, ...(y ? { b: y } : { b: false }) }); return f(x) }
export function satisfied(x: boolean): R { return { a: 1, ...(x ? { b: x } : { b: false }) } satisfies R }
export function cast(x: boolean): R { return { a: 1, ...(x ? { b: x } : { b: false }) } as R }
export function branch(x: boolean, y: boolean): R { return y ? { a: 1, ...(x ? { b: x } : { b: false }) } : { a: 2, b: true } }
export function orElse(o: R | undefined, x: boolean): R { return o ?? { a: 1, ...(x ? { b: x } : { b: false }) } }
export function toOptional(x: boolean): Opt { return { a: 1, ...(x ? { b: x } : { b: false }) } }
export function toWide(x: boolean): Wide { return { a: 1, ...(x ? { b: x } : { b: false }) } }
export function toNil(x: boolean): R | undefined { return { a: 1, ...(x ? { b: x } : { b: false }) } }
export function toKinds(x: boolean): R | string { return { a: 1, ...(x ? { b: x } : { b: false }) } }
export function overBase(o: R, x: boolean): R { return { ...o, ...(x ? { b: x } : { b: false }) } }
export function nested(x: boolean, y: boolean): R { return { a: 1, ...(x ? { b: x } : y ? { b: y } : { b: false }) } }
export function parenthesized(x: boolean): R { return { a: 1, ...((x ? ({ b: x }) : ({ b: false }))) } }
export function addsOne(x: boolean, y: boolean): Wide { return { a: 1, ...(x ? { b: x } : y ? { b: y } : { b: false, c: 4 }) } }
export function twice(x: boolean, y: boolean): Wide { return { a: 1, ...(x ? { b: x } : { b: false }), ...(y ? { c: 1 } : { c: 2 }) } }
export function mayFail(n: number, x: boolean): R { return { a: positive(n), ...(x ? { b: x } : { b: false }) } }

// The position demands nothing.
export function noPlace(x: boolean): number { return ({ a: 1, ...(x ? { b: x } : { b: false }) }).a }
export function noPlaceTag(x: boolean): boolean { return ({ a: 1, ...(x ? { b: x } : { b: false }) }).b }
export function inferred(x: boolean): number { const r = { a: 1, ...(x ? { b: x } : { b: false }) }; return r.b ? r.a : 0 }
export function inferredFlows(x: boolean): R { const r = { a: 1, ...(x ? { b: x } : { b: false }) }; return r }
export function inferredText(x: boolean): string { const r = { a: 1, ...(x ? { b: "p" as const } : { b: "q" as const }) }; return r.b === "p" ? "yes" : r.b }

// The position demands a tagged union, and the side taken gives the tag.
export function tagWhole(x: boolean): U { return { ...(x ? { k: "a", n: 1 } : { k: "b", s: "z" }) } }
export function tagFirst(n: number, x: boolean): V { return { ...(x ? { k: "a" } : { k: "b" }), n } }
export function tagLast(n: number, x: boolean): V { return { n, ...(x ? { k: "a" } : { k: "b" }) } }
export function tagNested(n: number, x: boolean, y: boolean): V { return { n, ...(x ? { k: "a" } : y ? { k: "b" } : { k: "c" }) } }
export function tagTwice(n: number, x: boolean, y: boolean): V { return { n, ...(x ? { k: "a" } : { k: "b" }), ...(y ? { k: "c" } : {}) } }
export function tagFixed(n: number, x: boolean): V { return { k: "a", ...(x ? { n } : { n: 2 }) } }
export function tagOver(n: number, x: boolean): V { return { ...(x ? { k: "a" } : { k: "b" }), n, k: "c" } }
export function tagOverVariant(v: VA, x: boolean): V { return { ...v, ...(x ? { k: "b" } : {}) } }
export function tagOfValues(a: VA, x: boolean): V { return { ...(x ? a : { k: "c", n: 4 }), n: 9 } }
export function tagBoolean(x: boolean): B { return { n: 1, ...(x ? { ok: x } : { ok: false }) } }
export function tagUnderNil(n: number, x: boolean): V | undefined { return { n, ...(x ? { k: "a" } : { k: "b" }) } }
export function tagListed(n: number, x: boolean): readonly V[] { return [{ n, ...(x ? { k: "a" } : { k: "b" }) }] }
// What holds the literal is typed by its place too: the checker's own type of the literal has no `m`.
export function tagHeld(n: number, x: boolean): { readonly w: W; readonly n: number } { return { w: { n, ...(x ? { k: "a" } : { k: "b" }) }, n: 1 } }
export function tagHeldListed(n: number, x: boolean): readonly W[] { return [{ n, ...(x ? { k: "a" } : { k: "b" }) }, { k: "c" }] }
export function tagInBranch(n: number, x: boolean, y: boolean): W { return y ? { n, ...(x ? { k: "a" } : { k: "b" }) } : { k: "c" } }
export function tagInferred(n: number, x: boolean): number { const v = { n, ...(x ? { k: "a" as const } : { k: "b" as const }) }; return v.k === "a" ? v.n : 0 }
export function tagInferredFlows(n: number, x: boolean): V { const v = { n, ...(x ? { k: "a" as const } : { k: "b" as const }) }; return v }
export function tagEmptyList(x: boolean): L { return { n: 1, f: [], ...(x ? { k: "a" } : { k: "b" }) } }
export function tagEmptyOverBase(o: { readonly n: number }, x: boolean): L { return { ...o, f: [], ...(x ? { k: "a" } : { k: "b" }) } }
export function tagEmptyOverVariant(v: LA, x: boolean): L { return { ...v, f: [], ...(x ? { k: "b" } : {}) } }
export function tagSidesEmpty(x: boolean): S { return { ...(x ? { k: "a", ks: [] } : { k: "b", m: 1 }) } }
export function tagRecord(n: number, x: boolean): H { return { r: { a: n, b: x }, ...(x ? { k: "a" } : { k: "b" }) } }
// `satisfies` checks the literal and demands nothing: the local keeps the type of the literal.
export function satisfiedTag(n: number, x: boolean): number { const v = { n, ...(x ? { k: "a" } : { k: "b" }) } satisfies V; return v.k === "a" ? v.n : 0 }
export function satisfiedRecord(n: number, x: boolean): number { const v = { a: n, ...(x ? { b: x } : { b: false }) } satisfies R; return v.b ? v.a : 0 }
export function satisfiedFixed(n: number, x: boolean): number { const v = { k: "a", ...(x ? { n } : { n: 2 }) } satisfies V; return v.n }
