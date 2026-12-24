/** T-P6-113: an array element or a tuple member of a tagged union, read after the checker narrowed it to one variant. */

import { Data } from "effect"

export type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
export type Three = { readonly kind: "x"; readonly x: string } | { readonly kind: "y"; readonly y: number } | { readonly kind: "z" }
export type Alias = S
export type Flag = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly code: number }

function textOf(s: Extract<S, { readonly _tag: "A" }>): string {
  return s.a
}
function describe(s: S): string {
  return s._tag === "A" ? s.a : "b"
}

// A tuple member that is always there.
export function memberField(t: readonly [number, S]): string {
  return t[1]._tag === "A" ? t[1].a : "b"
}
export function memberElse(t: readonly [number, S]): number {
  return t[1]._tag === "A" ? 100 : t[1].b
}
export function memberBound(t: readonly [number, S]): string {
  if (t[1]._tag === "A") {
    const s = t[1]
    return s.a
  }
  return "b"
}
export function memberArg(t: readonly [number, S]): string {
  return t[1]._tag === "A" ? textOf(t[1]) + describe(t[1]) : "b"
}
export function memberRet(t: readonly [number, S]): S {
  if (t[1]._tag === "A") return t[1]
  return { _tag: "B", b: 7 }
}
export function memberFirst(t: readonly [S, number]): string {
  return t[0]._tag === "A" ? t[0].a : "b"
}
export function memberOnly(t: readonly [S]): string {
  return t[0]._tag === "A" ? t[0].a : "b"
}
export function memberSwitch(t: readonly [number, Three]): string {
  switch (t[1].kind) {
    case "x":
      return t[1].x
    case "y":
      return t[1].y === 0 ? "zero" : "y"
    default:
      return t[1].kind
  }
}
export function memberFlag(t: readonly [number, Flag]): string {
  return t[1].ok ? t[1].value : "no"
}
export function memberHeld(h: { readonly t: readonly [number, S] }): string {
  return h.t[1]._tag === "A" ? h.t[1].a : "b"
}
export function memberClosure(t: readonly [number, S], ys: readonly string[]): readonly boolean[] {
  return ys.map((y) => t[1]._tag === "A" && t[1].a === y)
}
export function memberTag(t: readonly [number, S]): string {
  return t[1]._tag === "A" ? t[1]._tag : "b"
}

// A tuple member that may be a nil.
export function undefField(t: readonly [number, S | undefined]): string {
  return t[1] !== undefined && t[1]._tag === "A" ? t[1].a : "b"
}
export function undefBound(t: readonly [number, S | undefined]): string {
  if (t[1] === undefined || t[1]._tag === "B") return "b"
  const s = t[1]
  return s.a
}
export function undefRet(t: readonly [number, S | undefined]): S {
  if (t[1] !== undefined && t[1]._tag === "A") return t[1]
  return { _tag: "B", b: 7 }
}
export function nullField(t: readonly [number, S | null]): string {
  return t[1] !== null && t[1]._tag === "A" ? t[1].a : "b"
}
export function bothField(t: readonly [number, S | null | undefined]): string {
  return t[1] !== null && t[1] !== undefined && t[1]._tag === "A" ? t[1].a : "b"
}
export function bothBound(t: readonly [number, S | null | undefined]): string {
  if (t[1] === undefined || t[1] === null || t[1]._tag === "B") return "b"
  const s = t[1]
  return s.a
}

// An array element.
export function elemField(xs: readonly S[]): string {
  return xs[0] !== undefined && xs[0]._tag === "A" ? xs[0].a : "b"
}
export function elemBound(xs: readonly S[]): string {
  if (xs[0] === undefined || xs[0]._tag === "B") return "b"
  const s = xs[0]
  return s.a + textOf(s) + describe(s)
}
export function elemLet(xs: readonly S[]): number {
  if (xs[0] === undefined || xs[0]._tag === "A") return 100
  let s = xs[0]
  if (s.b === 3) s = { _tag: "B", b: 4 }
  return s.b
}
export function elemWide(xs: readonly S[]): string {
  if (xs[0] === undefined || xs[0]._tag === "B") return "b"
  const s: S = xs[0]
  return describe(s)
}
export function elemMaybe(xs: readonly S[]): string {
  if (xs[0] === undefined || xs[0]._tag === "B") return "b"
  const s: S | undefined = xs[0]
  return s === undefined ? "u" : describe(s)
}
export function elemArg(xs: readonly S[]): string {
  return xs[0] !== undefined && xs[0]._tag === "A" ? textOf(xs[0]) + describe(xs[0]) : "b"
}
export function elemRet(xs: readonly S[]): S {
  if (xs[0] !== undefined && xs[0]._tag === "A") return xs[0]
  return { _tag: "B", b: 7 }
}
export function elemAt(xs: readonly S[], i: number): string {
  if (xs[i] === undefined || xs[i]._tag === "B") return "b"
  return xs[i].a
}
export function elemAlias(xs: readonly Alias[]): string {
  return xs[0] !== undefined && xs[0]._tag === "A" ? xs[0].a : "b"
}
export function elemOptional(xs: readonly (S | undefined)[]): string {
  if (xs[0] === undefined || xs[0]._tag === "B") return "b"
  const s = xs[0]
  return s.a + xs[0].a
}
export function elemChained(xs: readonly S[] | undefined): string {
  return xs?.[0] !== undefined && xs[0]._tag === "A" ? xs[0].a : "b"
}
export function elemChainedTag(xs: readonly S[]): string {
  return xs[0]?._tag === "A" ? xs[0].a : "b"
}
export function elemNested(xs: readonly (readonly [S, number])[]): string {
  return xs[0] !== undefined && xs[0][0]._tag === "A" ? xs[0][0].a : "b"
}
// The receiver has bindings of its own, and the option is kept.
export function elemNestedBound(xs: readonly (readonly S[])[]): string {
  if (xs[0] === undefined || xs[0][1] === undefined || xs[0][1]._tag === "B") return "b"
  const s = xs[0][1]
  return s.a
}
export function elemSwitch(xs: readonly Three[]): string {
  if (xs[0] === undefined) return "u"
  switch (xs[0].kind) {
    case "x":
      return xs[0].x
    case "y":
      return xs[0].y === 0 ? "zero" : "y"
    case "z":
      return "z"
  }
}

// Nothing is narrowed: the read is the union.
export function whole(t: readonly [number, S], xs: readonly S[]): S {
  return xs[0] ?? t[1]
}

// Predicates that lie: the narrowed read of a `B` is a model failure, never a value.
type A = Extract<S, { readonly _tag: "A" }>
function claims(x: S | undefined): x is A {
  return x !== undefined
}
export function liedMember(t: readonly [number, S]): S {
  return claims(t[1]) ? t[1] : { _tag: "B", b: 7 }
}
export function liedElem(xs: readonly S[]): S {
  return claims(xs[0]) ? xs[0] : { _tag: "B", b: 7 }
}
export function liedBound(xs: readonly S[]): S {
  if (!claims(xs[0])) return { _tag: "B", b: 7 }
  const s = xs[0]
  return s
}

// A code unit of a string: no element type is declared for it.
export function textAt(s: string): string {
  if (s[0] === undefined) return "none"
  const c = s[0]
  return c + s[0]
}

// Two variants of three are left: the read is still the union.
export function subMember(t: readonly [number, Three]): Three {
  if (t[1].kind === "x") return { kind: "z" }
  return t[1]
}
export function subElem(xs: readonly Three[]): Three {
  if (xs[0] === undefined || xs[0].kind === "x") return { kind: "z" }
  const y = xs[0]
  return y
}

// A member two unions share by declaration: narrowed through the union the element is declared at.
type Shared = { readonly _tag: "A"; readonly a: string }
export type Left = Shared | { readonly _tag: "B"; readonly b: number }
export type Right = Shared | { readonly _tag: "C"; readonly c: number }
export function sharedMember(t: readonly [Left, Right]): string {
  return t[1]._tag === "A" ? t[1].a : "c"
}
export function sharedElem(ls: readonly Left[], rs: readonly Right[]): string {
  if (rs[0] === undefined || rs[0]._tag === "C") return ls[0]?._tag ?? "u"
  const s = rs[0]
  return s.a
}

// Data classes: the narrowed value is the class's record, tag included.
export class Plain extends Data.TaggedError("Plain")<{ readonly n: number }> {}
export class Other extends Data.TaggedError("Other")<{ readonly m: number }> {}
export type Boom = Plain | Other
function tagOf(p: Plain): string {
  return p._tag
}
export function classMember(t: readonly [number, Boom]): number {
  return t[1]._tag === "Plain" ? t[1].n : t[1].m + 100
}
export function classArg(t: readonly [number, Boom]): string {
  return t[1]._tag === "Plain" ? tagOf(t[1]) : "o"
}
export function classElem(xs: readonly Boom[]): string {
  if (xs[0] === undefined || xs[0]._tag === "Other") return "o"
  const p = xs[0]
  return p.n === 3 ? "three" : tagOf(p)
}

// Narrowed by a predicate to an intersection the union does not hold: the member's own fields are read.
interface Extra {
  readonly more: string
}
function isMore(u: S | undefined): u is A & Extra {
  return u !== undefined && u._tag === "A"
}
export function mergedMember(t: readonly [number, S]): string {
  return isMore(t[1]) ? t[1].a + t[1]._tag : "b"
}
export function mergedUndef(t: readonly [number, S | undefined]): string {
  return isMore(t[1]) ? t[1].a : "b"
}
export function mergedElem(xs: readonly S[]): string {
  return isMore(xs[0]) ? xs[0].a + xs[0]._tag : "b"
}
