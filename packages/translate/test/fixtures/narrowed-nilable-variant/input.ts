/** T-P6-140: a place declared at an option of a tagged union, read whole or for its tag after the checker narrowed the
 * union to one variant while a nil is still possible. */

import { Data } from "effect"

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type S = { readonly ok: true; readonly data: number } | { readonly ok: false; readonly error: string }

// The three nil forms, the tag.
export function rest(u: U | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function restNull(u: U | null): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }
export function restBoth(u: U | null | undefined): string | undefined { if (u?._tag === "B") return "b"; return u?._tag }

// The three nil forms, the whole value.
export function value(u: U | undefined): U | undefined { if (u?._tag === "B") return undefined; return u }
export function valueNull(u: U | null): U | null { if (u?._tag === "B") return null; return u }
export function valueBoth(u: U | null | undefined): U | null | undefined { if (u?._tag === "B") return undefined; return u }
// Narrowed to the variant by its own tag's `!==`, and to the other variant.
export function other(u: U | undefined): U | undefined { if (u?._tag === "A") return undefined; return u }
// One nil of the two removed as well.
export function noUndefined(u: U | null | undefined): U | null { if (u === undefined || u?._tag === "B") return null; return u }
export function noNull(u: U | null | undefined): U | undefined { if (u === null || u?._tag === "B") return undefined; return u }
export function noNullTag(u: U | null | undefined): string | undefined { if (u === null || u?._tag === "B") return "x"; return u?._tag }

// The value typed at the variant, its fields, a nil test, a truthiness, a default.
export function bound(u: U | null | undefined): number {
  if (u?._tag === "B") return -2
  const v = u
  return v === undefined ? -1 : v === null ? -3 : v.a
}
export function chained(u: U | undefined): number | undefined { if (u?._tag === "B") return -2; return u?.a }
export function chainedBoth(u: U | null | undefined): number | undefined { if (u?._tag === "B") return -2; return u?.a }
export function truthy(u: U | null | undefined): number { if (u?._tag === "B") return -2; return u ? u.a : -1 }
export function negated(u: U | undefined): boolean { if (u?._tag === "B") return true; return !u }
export function orElse(u: U | undefined, d: U): U { if (u?._tag === "B") return d; return u ?? d }
export function orElseBoth(u: U | null | undefined, d: U): U { if (u?._tag === "B") return d; return u ?? d }
export function andTest(u: U | undefined, c: boolean): number { if (u?._tag === "B") return -2; return u && c ? u.a : -1 }
export function isNil(u: U | null | undefined): boolean { if (u?._tag === "B") return false; return u === null || u === undefined }
function give(u: U | null | undefined): U | null | undefined { return u }
export function argument(u: U | null | undefined): U | null | undefined { if (u?._tag === "B") return null; return give(u) }

// The tag tested again.
export function again(u: U | undefined): boolean { if (u?._tag === "B") return false; return u?._tag === "A" }
export function againNot(u: U | null | undefined): boolean { if (u?._tag === "B") return false; return u?._tag !== "A" }
export function sameTag(u: U | undefined, v: U | undefined): boolean { if (u?._tag === "B") return false; return u?._tag === v?._tag }
export function sameTagPresent(u: U | undefined, v: U): boolean { if (u?._tag === "B") return false; return v._tag === u?._tag }
export function sameTagLeft(u: U | undefined, v: U): boolean { if (u?._tag === "B") return false; return u?._tag === v._tag }
export function present(u: U | undefined): boolean { if (u?._tag !== "A") return false; return u._tag === "A" }
export function tagOr(u: U | undefined): string { if (u?._tag === "B") return "b"; return u?._tag ?? "none" }
export function chosen(u: U | undefined): string | undefined { return u?._tag === "B" ? "b" : u?._tag }
export function switched(u: U | undefined): U | undefined {
  switch (u?._tag) {
    case "B": return undefined
    default: return u
  }
}

// A boolean tag.
export function flag(s: S | null | undefined): boolean | undefined { if (s?.ok === false) return undefined; return s?.ok }
export function flagOff(s: S | undefined): boolean | undefined { if (s?.ok === true) return undefined; return s?.ok }

// A place declared at one variant and a nil.
export function declared(a: Extract<U, { readonly _tag: "A" }> | null | undefined): string | undefined { return a?._tag }
export function declaredIs(a: Extract<U, { readonly _tag: "A" }> | undefined): boolean { return a?._tag === "A" }

// A write in the narrowed branch.
export function written(u: U | undefined): string | undefined {
  let x = u
  if (x?._tag === "B") { x = undefined }
  return x?._tag
}
export function writtenValue(u: U | null | undefined): U | null | undefined {
  let x = u
  if (x?._tag === "B") { x = null }
  return x
}

// The receiver: a field, a field through a chain, a tuple member, an array element.
export interface Holder { readonly u: U | undefined; readonly n: U | null; readonly both: U | null | undefined; readonly opt?: U }
export interface Inner { readonly inner: U }
export function field(h: Holder): U | undefined { if (h.u?._tag === "B") return undefined; return h.u }
export function fieldTag(h: Holder): string | undefined { if (h.u?._tag === "B") return "b"; return h.u?._tag }
export function fieldNull(h: Holder): U | null { if (h.n?._tag === "B") return null; return h.n }
export function fieldBoth(h: Holder): U | null | undefined { if (h.both?._tag === "B") return undefined; return h.both }
export function fieldBothTag(h: Holder): string | undefined { if (h.both?._tag === "B") return "b"; return h.both?._tag }
export function fieldOptional(h: Holder): U | undefined { if (h.opt?._tag === "B") return undefined; return h.opt }
export function linked(h: Inner | undefined): U | undefined { if (h?.inner._tag === "B") return undefined; return h?.inner }
export function linkedTag(h: Inner | undefined): string | undefined { if (h?.inner._tag === "B") return "b"; return h?.inner._tag }
export function member(t: readonly [number, U | undefined]): U | undefined { if (t[1]?._tag === "B") return undefined; return t[1] }
export function memberTag(t: readonly [number, U | null | undefined]): string | undefined { if (t[1]?._tag === "B") return "b"; return t[1]?._tag }
export function memberBoth(t: readonly [number, U | null | undefined]): U | null | undefined { if (t[1]?._tag === "B") return undefined; return t[1] }
export function element(xs: readonly U[]): U | undefined { if (xs[0]?._tag === "B") return undefined; return xs[0] }
export function elementTag(xs: readonly U[]): string | undefined { if (xs[0]?._tag === "B") return "b"; return xs[0]?._tag }

// A union of Effect data classes: the checker types the variant at the class.
export class Plain extends Data.TaggedError("Plain")<{ readonly n: number }> {}
export class Other extends Data.TaggedError("Other")<{ readonly m: string }> {}
export type Booms = Plain | Other
export function boomTag(e: Booms | undefined): string | undefined { if (e?._tag === "Other") return "o"; return e?._tag }
export function boomIs(e: Booms | null | undefined): boolean { if (e?._tag === "Other") return false; return e?._tag === "Plain" }
export function boomField(e: Booms | undefined): number | undefined { if (e?._tag === "Other") return -1; return e?.n }
export function boomValue(e: Booms | undefined): Booms | undefined { if (e?._tag === "Other") return undefined; return e }

export function boomSame(e: Booms | undefined, b: Booms): boolean { if (e?._tag === "Other") return false; return b._tag === e?._tag }

// Three variants: narrowed to two the value is the union's, narrowed to one the variant's.
export type Three = { readonly kind: "x"; readonly x: string } | { readonly kind: "y"; readonly y: number } | { readonly kind: "z" }
export function toTwo(u: Three | undefined): string | undefined { if (u?.kind === "x") return u.x; return u?.kind }
export function toOne(u: Three | null | undefined): Three | null | undefined { if (u?.kind === "x" || u?.kind === "y") return null; return u }
export function toOneTag(u: Three | null | undefined): string | undefined { if (u?.kind === "x" || u?.kind === "z") return "-"; return u?.kind }

// An element read through a chain, an element that holds its own `undefined`.
export function elementChained(xs: readonly U[] | undefined): U | undefined { if (xs?.[0]?._tag === "B") return undefined; return xs?.[0] }
export function elementOptional(xs: readonly (U | undefined)[]): string | undefined { if (xs[0]?._tag === "B") return "b"; return xs[0]?._tag }

// The narrowing is fallible: in a callback, and in a loop.
export function mapped(xs: readonly (U | undefined)[]): readonly (string | undefined)[] { return xs.map((u) => u?._tag === "B" ? "b" : u?._tag) }
export function looped(xs: readonly (U | undefined)[]): number {
  let n = 0
  for (const u of xs) {
    if (u?._tag === "B") continue
    const v = u
    if (v !== undefined) n = n + v.a
  }
  return n
}

// A predicate that lies: the checker's narrowing is wrong.
function lies(u: U | null | undefined): u is Extract<U, { readonly _tag: "A" }> | null | undefined { return u !== null }
export function lied(u: U | null | undefined): U | null | undefined { return lies(u) ? u : null }
export function liedTag(u: U | null | undefined): string | undefined { return lies(u) ? u?._tag : "no" }

// Not narrowed: as before.
export function whole(u: U | null | undefined): U | null | undefined { return u }
