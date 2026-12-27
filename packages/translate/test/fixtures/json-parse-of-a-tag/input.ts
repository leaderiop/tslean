// T-P6-340: `JSON.parse(s) as A` for a variant `A`: the parsed object has any tag, or none, and the Lean record of a variant has no field
// for it. Each function takes the tag, or the text, the parsed value is made with, and reads the tag back.
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
interface Holder {
  readonly a: A
}
interface Optional {
  readonly a?: A
}
interface OrUndefined {
  readonly a: A | undefined
}
interface Deep {
  readonly rows: readonly Holder[]
}
type Ok = { readonly ok: true; readonly v: number }
type No = { readonly ok: false; readonly v: number }
type Res = Ok | No
/** A variant that holds a variant of another union. */
type Outer = { readonly kind: "outer"; readonly a: A; readonly flag: Ok }
type Nest = Outer | { readonly kind: "leaf" }
/** Tags of which the text needs care, in a field that does too. */
type Odd = { readonly "the \"tag\"": "é \"q\" \\ 😀"; readonly v: number }
type Odds = Odd | { readonly "the \"tag\"": "b"; readonly v: number }
/** A tag that every object inherits a value for. */
type Made = { readonly constructor: "A"; readonly v: number }
type Mades = Made | { readonly constructor: "B"; readonly v: number }
/** A variant with a type argument. */
type Some<T> = { readonly _tag: "Some"; readonly value: T }
type Maybe<T> = Some<T> | { readonly _tag: "None" }
/** A variant of two unions, one told apart by another field. */
type Two = { readonly _tag: "Two"; readonly v: number }
type First = Two | { readonly _tag: "One"; readonly v: number }
type Second = Two | { readonly _tag: "Three"; readonly v: number }
/** A variant with nothing but its tag. */
type Bare = { readonly _tag: "bare" }
type Bares = Bare | { readonly _tag: "full"; readonly v: number }

const tagOf = (u: U): string => u._tag
const isOk = (r: Res): string => (r.ok ? "yes" : "no")
const isA = (u: U): string => {
  switch (u._tag) {
    case "A":
      return "A"
    case "B":
      return "B"
  }
}
const kindOf = (n: Nest): string => n.kind
const oddOf = (o: Odds): string => o["the \"tag\""]
const madeOf = (m: Mades): string => m.constructor
const maybeOf = (m: Maybe<number>): string => m._tag
const firstOf = (x: First): string => x._tag
const secondOf = (x: Second): string => x._tag
const bareOf = (b: Bares): string => b._tag

export function whole(t: string): string { return tagOf(JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A) }
export function ownRead(t: string): string { return (JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A)._tag }
export function annotated(t: string): string { const a: A = JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A; return a._tag }
export function switched(t: string): string { return isA(JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A) }
export function inside(t: string): string { const h = JSON.parse(JSON.stringify({ a: { _tag: t, v: 1 } })) as Holder; return tagOf(h.a) }
export function nullable(t: string): string { const a = JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A | null; return a === null ? "null" : tagOf(a) }
export function optional(t: string): string { const h = JSON.parse(JSON.stringify({ a: { _tag: t, v: 1 } })) as Optional; return h.a === undefined ? "none" : tagOf(h.a) }
export function orUndefined(t: string): string { const h = JSON.parse(JSON.stringify({ a: { _tag: t, v: 1 } })) as OrUndefined; return h.a === undefined ? "none" : tagOf(h.a) }
export function element(t: string): string { const xs = JSON.parse('[{"_tag":"A","v":1},{"_tag":"' + t + '","v":2}]') as A[]; const a = xs[1]; return a === undefined ? "none" : tagOf(a) }
export function deep(t: string): string { const d = JSON.parse('{"rows":[{"a":{"_tag":"' + t + '","v":1}}]}') as Deep; let out = ""; for (const h of d.rows) out += tagOf(h.a); return out }
export function nested(t: string): string { const n = JSON.parse(JSON.stringify({ kind: "outer", a: { _tag: t, v: 1 }, flag: { ok: true, v: 1 } })) as Outer; return kindOf(n) + tagOf(n.a) + isOk(n.flag) }
export function outer(t: string): string { return kindOf(JSON.parse(JSON.stringify({ kind: t === "A" ? "outer" : t, a: { _tag: "A", v: 1 }, flag: { ok: true, v: 1 } })) as Outer) }
export function flag(t: string): string { return isOk(JSON.parse(JSON.stringify({ ok: t === "A", v: 1 })) as Ok) }
export function notFlag(t: string): string { return isOk(JSON.parse(JSON.stringify({ ok: t !== "A", v: 1 })) as No) }
export function bare(t: string): string { return bareOf(JSON.parse(JSON.stringify({ _tag: t === "A" ? "bare" : t })) as Bare) }
export function generic(t: string): string { return maybeOf(JSON.parse(JSON.stringify({ _tag: t === "A" ? "Some" : t, value: 1 })) as Some<number>) }
export function twoUnions(t: string): string { const x = JSON.parse(JSON.stringify({ _tag: t === "A" ? "Two" : t, v: 1 })) as Two; return firstOf(x) + secondOf(x) }
export function odd(t: string): string { return oddOf(JSON.parse(JSON.stringify({ "the \"tag\"": t === "A" ? "é \"q\" \\ 😀" : t, v: 1 })) as Odd) }
/** The tag, or another value of its key, or no key at all, written in the text. */
export function text(s: string): string { return tagOf(JSON.parse(s) as A) }
export function flagText(s: string): string { return isOk(JSON.parse(s) as Ok) }
export function madeText(s: string): string { return madeOf(JSON.parse(s) as Made) }
export function bareText(s: string): string { return bareOf(JSON.parse(s) as Bare) }
/** The failure of the decoder is a model failure and no exception: nothing catches it. */
export function caught(t: string): string { try { return tagOf(JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A) } catch { return "caught" } }
/** Two unions tell the record apart, each by its own field: the type says both, and both are compared. */
type Both = { readonly _tag: "A"; readonly kind: "k"; readonly v: number }
type ByTag = Both | { readonly _tag: "B"; readonly v: number }
type ByKind = Both | { readonly kind: "l"; readonly v: number }
const byTag = (x: ByTag): string => x._tag
const byKind = (x: ByKind): string => x.kind
export function both(t: string): string { const x = JSON.parse(JSON.stringify({ _tag: t, kind: "k", v: 1 })) as Both; return byTag(x) + byKind(x) }
export function bothKinds(t: string): string { const x = JSON.parse(JSON.stringify({ _tag: "A", kind: t === "A" ? "k" : t, v: 1 })) as Both; return byTag(x) + byKind(x) }
/** A record of no union says its constant too. */
type Alone = { readonly _tag: "A"; readonly alone: number }
export function alone(t: string): string { return (JSON.parse(JSON.stringify({ _tag: t, alone: 1 })) as Alone)._tag }
