/** T-P6-145: the tag of a value a user type predicate narrowed to a variant of a tagged union. The predicates claim more
 * than they test, so the value may be another variant: Node reads that variant's tag. */

import { Data } from "effect"

export type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
export type A = Extract<S, { readonly _tag: "A" }>
export type Flag = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly code: number }
export type Three = { readonly kind: "x"; readonly x: string } | { readonly kind: "y"; readonly y: number } | { readonly kind: "z" }
export interface Holder {
  readonly s: S
  readonly o?: S
}
interface Extra {
  readonly more: string
}
class Plain extends Data.TaggedError("Plain")<{ readonly n: number }> {}
class Other extends Data.TaggedError("Other")<{ readonly m: number }> {}
export type Booms = Plain | Other

function claims(x: S | undefined): x is A {
  return x !== undefined
}
function isMore(x: S | undefined): x is A & Extra {
  return x !== undefined
}
function claimsAlways(x: S | null | undefined): x is A {
  return x !== undefined || x === undefined
}
function claimsOk(x: Flag): x is Extract<Flag, { readonly ok: true }> {
  return x.ok || !x.ok
}
function claimsXy(x: Three): x is Exclude<Three, { readonly kind: "z" }> {
  return x.kind !== "x" || x.kind === "x"
}
function claimsPlain(x: Booms): x is Plain {
  return x._tag === "Plain" || x._tag === "Other"
}

// The receivers: a local, a record field, a tuple member, an array element, each stored at the union.
export function localTag(s: S): string {
  return claims(s) ? s._tag : "n"
}
export function field(h: Holder): string {
  return claims(h.s) ? h.s._tag : "n"
}
export function member(t: readonly [number, S]): string {
  return claims(t[1]) ? t[1]._tag : "n"
}
export function elem(xs: readonly S[]): string {
  return claims(xs[0]) ? xs[0]._tag : "n"
}
// Narrowed to an intersection with a record the union does not hold.
export function merged(s: S): string {
  return isMore(s) ? s._tag : "n"
}
export function mergedField(h: Holder): string {
  return isMore(h.s) ? h.s._tag : "n"
}
export function mergedMember(t: readonly [number, S]): string {
  return isMore(t[1]) ? t[1]._tag : "n"
}
export function mergedElem(xs: readonly S[]): string {
  return isMore(xs[0]) ? xs[0]._tag : "n"
}
// The receiver is stored at an option of the union.
export function optional(s: S | undefined): string {
  return claims(s) ? s._tag : "n"
}
export function optionalField(h: Holder): string {
  return claims(h.o) ? h.o._tag : "n"
}
export function mergedOptional(s: S | undefined): string {
  return isMore(s) ? s._tag : "n"
}
export function always(s: S | null | undefined): string {
  return claimsAlways(s) ? s._tag : "n"
}
export function alwaysElem(xs: readonly S[]): string {
  return claimsAlways(xs[0]) ? xs[0]._tag : "n"
}
export function chained(s: S): string {
  return claims(s) ? s?._tag : "n"
}
export function chainedOptional(s: S | undefined): string {
  return claims(s) ? s?._tag : "n"
}
// Other places the tag is read.
export function bound(s: S): string {
  if (!claims(s)) return "n"
  const tag = s._tag
  return tag + "!"
}
export function destructured(s: S): string {
  if (!claims(s)) return "n"
  const { _tag } = s
  return _tag
}
export function tested(s: S): boolean {
  return claims(s) && s._tag === "A"
}
export function testedNot(t: readonly [number, S]): boolean {
  return claims(t[1]) && t[1]._tag !== "A"
}
export function testedMerged(s: S): boolean {
  return isMore(s) && s._tag === "A"
}
export function testedElem(xs: readonly S[]): boolean {
  return claims(xs[0]) && "A" === xs[0]._tag
}
export function switchedClaim(s: S): string {
  if (!claims(s)) return "n"
  switch (s._tag) {
    case "A":
      return "is A"
    default:
      return "is not A"
  }
}
export function closure(s: S, ys: readonly string[]): readonly string[] {
  return ys.map((y) => (claims(s) ? s._tag + y : y))
}
export function looped(xs: readonly S[]): string {
  let out = ""
  for (const x of xs) {
    if (claims(x)) out += x._tag
  }
  return out
}
export function flag(f: Flag): boolean {
  return claimsOk(f) ? f.ok : false
}
export function subUnion(t: Three): string {
  return claimsXy(t) ? t.kind : "n"
}
export function classTag(b: Booms): string {
  return claimsPlain(b) ? b._tag : "n"
}
// The receiver is no place of the union: an assertion, and a call whose result is declared at the variant.
export function asserted(s: S): string {
  return (s as A)._tag
}
function variantOf(s: S): A {
  if (s._tag === "A") return s
  throw new Error("no A")
}
export function called(s: S): string {
  return variantOf(s)._tag
}
export function testedAsserted(s: S): boolean {
  return (s as A)._tag === "A"
}
export function testedCall(s: S): boolean {
  return variantOf(s)._tag === "A"
}
// Declared at the variant itself.
export function declared(a: A): string {
  return a._tag
}
export function testedDeclared(a: A): boolean {
  return a._tag === "A"
}
export function declaredOptional(a: A | undefined): string {
  return a === undefined ? "n" : a._tag
}
// A checked narrowing.
export function checked(s: S): string {
  return s._tag === "A" ? s._tag : s._tag + "?"
}
export function switched(t: readonly [number, Three]): string {
  switch (t[1].kind) {
    case "x":
      return t[1].kind + t[1].x
    case "y":
      return t[1].kind
    default:
      return t[1].kind
  }
}
// The receiver is a field read through a `?.` on a holder the checker narrowed to present: a parameter, a field, an
// element. The predicate may lie.
export interface Deep {
  readonly oh?: Holder
  readonly hs: readonly Holder[]
}
export function chainParam(h: Holder | undefined): string {
  return claims(h?.s) ? h?.s._tag : "n"
}
export function chainField(d: Deep): string {
  return claims(d.oh?.s) ? d.oh?.s._tag : "n"
}
export function chainElem(d: Deep): string {
  return claims(d.hs[0]?.s) ? d.hs[0]?.s._tag : "n"
}
export function chainParamTested(h: Holder | undefined): boolean {
  return claims(h?.s) && h?.s._tag === "A"
}
export function chainFieldTested(d: Deep): boolean {
  return claims(d.oh?.s) && d.oh?.s._tag === "A"
}
export function chainElemTested(d: Deep): boolean {
  return claims(d.hs[0]?.s) && d.hs[0]?.s._tag === "A"
}
// The same reads, the narrowing checked.
export function checkedParam(h: Holder | undefined): string {
  return h?.s._tag === "A" ? h?.s._tag : "n"
}
export function checkedField(d: Deep): string {
  return d.oh?.s._tag === "A" ? d.oh?.s._tag : "n"
}
export function checkedElem(d: Deep): string {
  return d.hs[0]?.s._tag === "A" ? d.hs[0]?.s._tag : "n"
}
export function checkedParamTested(h: Holder | undefined): boolean {
  return h?.s._tag === "A" && h?.s._tag === "A"
}
export function checkedFieldTested(d: Deep): boolean {
  return d.oh?.s._tag === "A" && d.oh?.s._tag === "A"
}
export function checkedElemTested(d: Deep): boolean {
  return d.hs[0]?.s._tag === "A" && d.hs[0]?.s._tag === "A"
}
export function checkedSwitch(d: Deep): string {
  switch (d.oh?.s._tag) {
    case "A":
      return d.oh?.s._tag
    case "B":
      return "is " + d.oh?.s._tag
    default:
      return "none"
  }
}
export function chainTwice(h: Holder | undefined): string {
  return h?.o?._tag === "A" ? h?.o?._tag : "n"
}
// Other reads through a `?.` on a present receiver.
export function chainData(h: Holder | undefined): string {
  return h?.s._tag === "A" ? h?.s.a : "n"
}
export function chainMergedData(s: S): string {
  return isMore(s) ? s?.a : "n"
}
export function chainOption(h: Holder): boolean {
  return h?.o === undefined
}
export function chainLength(d: Deep): number {
  return d?.hs?.length
}
export function chainTupleLength(t: readonly [number, S]): number {
  return t?.length
}
function same(s: S): S {
  return s
}
export function chainCall(s: S): string {
  return same(s)?._tag
}
export function chainVariantCall(s: S): string {
  return variantOf(s)?._tag
}
export function chainDeclared(a: A): string {
  return a?._tag
}
