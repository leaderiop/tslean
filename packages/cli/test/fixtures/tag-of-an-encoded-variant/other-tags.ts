/** T-P6-352: what `input.ts` would be in Node if its model were wrong in the tag alone. Never translated: the test runs these exports against
 * the oracle of `input.ts`, and each one must diverge. */
const other = (v: number) => ({ _tag: "B", v })
export function made(n: number) { return other(n) }
export function sameA(a: { readonly v: number }) { return { v: a.v } }
export function sameNo(r: { readonly e: string }) { return { ok: true, e: r.e } }
export function inField(a: { readonly v: number }) { return { a: other(a.v), n: a.v } }
export function inOption(a: { readonly v: number } | undefined) { return a === undefined ? undefined : other(a.v) }
export function inTuple(p: readonly [{ readonly v: number }, { readonly v: number }]) { return [other(p[1].v), other(p[0].v)] }
export function tagOf(a: { _tag: string }) { const tag = a._tag; a._tag = "B"; return tag }
// A union tells `Io` by one of its two tags, and the other is wrong.
export function madeIo(e: string): unknown { return { side: true, kind: "io", e } }
export function sameIo(x: { readonly e: string }): unknown { return { side: false, kind: "net", e: x.e } }
export function asSides(x: { readonly e: string }): unknown { return { side: false, e: x.e } }
