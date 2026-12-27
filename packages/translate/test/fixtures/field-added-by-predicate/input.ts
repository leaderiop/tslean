/** T-P6-223: a type predicate adds a field to a record, and the function uses only what the record it is stored as declares: each
 * is emitted, and gives Node's value. A predicate is false of the value 5, and its claim is false of every other. */
import { Context, Effect } from "effect"
export interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isAdded = (b: B): b is B & { readonly z: number } => b.v !== 5
const isExtra = (b: B): b is Extra => b.v !== 5
const isMaybe = (b: B | undefined): b is Extra | undefined => b === undefined || b.v !== 5
const isBoth = (b: B | null | undefined): b is Extra | null | undefined => b === undefined || b === null || b.v !== 5
const takesB = (b: B): number => b.v ?? 7
export function field(b: B): number { return isAdded(b) ? b.v ?? 1 : 9 }
export function passed(b: B): number { return isAdded(b) ? takesB(b) : 9 }
export function returned(b: B): B { return isExtra(b) ? b : { v: 9 } }
export function branch(b: B): B | null { return isExtra(b) ? b : null }
export function kind(b: B, f: boolean): boolean { let x: boolean | B = f; if (isExtra(b)) x = b; return typeof x === "boolean" }
export function kindReturned(b: B): boolean | B { if (isExtra(b)) return b; return false }
// A name holds the record the value is stored as, whatever the value is made of.
export function named(b: B): number { if (isExtra(b)) { const c = b; const d = c; return d.v ?? 1 } return 9 }
export function annotated(b: B): number { if (isExtra(b)) { const c: Extra = b; return takesB(c) } return 9 }
export function namedBack(b: B): B | null { if (isExtra(b)) { const c = b; return c } return null }
export function orNull(b: B): number { const c = isExtra(b) ? b : null; return c?.v ?? 1 }
export function orUndefined(b: B): number { const c = isExtra(b) ? b : undefined; return c !== undefined ? c.v ?? 1 : 9 }
export function either(b: B, d: B): number { if (isExtra(b) && isExtra(d)) { const c = b.v === 1 ? b : d; return c.v ?? 1 } return 9 }
export function eitherField(b: B, d: B): number { return isExtra(b) && isExtra(d) ? (b.v === 1 ? b : d).v ?? 1 : 9 }
export function nullish(b: B | undefined, d: B): number { if (isMaybe(b) && isExtra(d)) { const c = b ?? d; return c.v ?? 1 } return 9 }
export function either2(b: B | undefined, d: B): number { if (isMaybe(b) && isExtra(d)) { const c = b || d; return c.v ?? 1 } return 9 }
export function both(b: B | undefined): number { if (isMaybe(b)) { const c = b && b; return c?.v ?? 1 } return 9 }
export function asserted(b: B | undefined): number { if (b !== undefined && isMaybe(b)) { const c = b!; return c.v ?? 1 } return 9 }
export function chain(b: B | undefined): number { return isMaybe(b) ? b?.v ?? 1 : 9 }
export function nilable(b: B | null | undefined): number { if (isBoth(b)) { const c = b; return c?.v ?? 1 } return 9 }
export function element(xs: readonly B[]): number { if (xs[0] !== undefined && isExtra(xs[0])) { const c = xs[0]; return c.v ?? 1 } return 9 }
export function loop(xs: readonly B[]): number { let n = 0; for (const x of xs) if (isExtra(x)) { const c = x; n += c.v ?? 1 } return n }
export function nested(h: { readonly i: { readonly b: B } }): number { return isExtra(h.i.b) ? h.i.b.v ?? 1 : 9 }
// An assigned value lands at the record the name holds.
export function assigned(b: B, n: number): number { if (isExtra(b)) { let c = b; if (n > 1) c = { v: n, z: 1 }; return c.v ?? 1 } return 9 }
export function assignedClaim(b: B, d: B): number { if (isExtra(b)) { let c = b; for (const x of [1, 2]) if (isExtra(d) && x > 1) c = d; return c.v ?? 1 } return 9 }
export function assignedTry(b: B, d: B): number { if (isExtra(b)) { let c = b; try { if (isExtra(d)) c = d; if (d.v === 1) throw new Error("x") } catch { c = b } return c.v ?? 1 } return 9 }
// The spread gives each field the record lacks.
export function spread(b: B): number { if (isExtra(b)) { const c = { ...b, w: 1, z: 2 }; return c.z + (c.v ?? 1) } return 9 }
export function spreadName(b: B): number { if (isExtra(b)) { const c = b; const o = { ...c, z: 3 }; return o.z + (o.v ?? 1) } return 9 }
// A record whose tag is any string, claimed to be a variant, or the union: the tag it holds is read.
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
export interface S { readonly _tag: string; readonly v: number | undefined }
const isA = (s: S): s is A => s.v !== 5
const isU = (s: S): s is U => s.v !== 5
const isMaybeA = (s: S | undefined): s is A | undefined => s === undefined || s.v !== 5
export function tag(s: S): string { return isA(s) ? s._tag : "none" }
export function tagTest(s: S): boolean { return isA(s) ? s._tag === "A" : false }
export function tagName(s: S): string { if (isA(s)) { const c = s; return c._tag } return "none" }
export function tagChain(s: S | undefined): string { return isMaybeA(s) ? s?._tag ?? "absent" : "none" }
export function tagChainTest(s: S | undefined): boolean { return isMaybeA(s) ? s?._tag === "A" : false }
export function tagOfUnion(s: S): string { return isU(s) ? s._tag : "none" }
export function tagOfUnionTest(s: S): boolean { return isU(s) && s._tag === "A" }
export function tagSwitch(s: S): number { if (isU(s)) { switch (s._tag) { case "A": return 1; case "B": return 2 } } return 0 }
export function besideTag(s: S): number { return isU(s) ? s.v ?? 1 : 9 }
export function unionBack(s: S): S | null { return isU(s) ? s : null }
export function unionName(b: B): number { const q = (x: B): x is U => x.v !== 5; if (q(b)) { const c = b; return c.v ?? 1 } return 9 }
// A variant that gains a field keeps its own tag.
const isMore = (a: A): a is A & { readonly z: number } => a.v !== 5
const tagOf = (a: A): string => a._tag
export function variantTag(a: A): string { return isMore(a) ? a._tag : "none" }
export function variantTagTest(a: A): boolean { return isMore(a) ? a._tag === "A" : false }
export function variantPassed(a: A): string { return isMore(a) ? tagOf(a) : "none" }
// A string and an array that gain a field.
export function length(s: string): number { const q = (x: string): x is string & { readonly z: number } => true; return q(s) ? s.length : 9 }
// A tag that may be absent.
export interface O { readonly _tag?: string; readonly v: number | undefined }
const isOptionalA = (o: O): o is O & A => o.v !== 5
const isPlainA = (o: { readonly _tag?: string; readonly v: number | undefined }): o is A => o.v !== 5
export function optionalTagTest(o: O): boolean { return isPlainA(o) ? o._tag === "A" : false }
export function optionalTagTestBoth(o: O): boolean { return isOptionalA(o) ? o._tag === "A" : false }
export function optionalTag(o: O): string { return isPlainA(o) ? o._tag : "none" }
// The union has a variant with a field that nothing claims.
type W = A | { readonly _tag: "C"; readonly q: number }
const sizeOf = (w: W): number => (w._tag === "A" ? w.v ?? 1 : w.q)
export function variantWidened(a: A): number { return isMore(a) ? sizeOf(a) : 9 }
// The record is rebuilt as the variant claimed: the tag it holds is checked, and a false claim is a model failure.
type A1 = { readonly _tag: "A"; readonly v: number }
interface Literal { readonly _tag: "A"; readonly v: number | undefined }
const isA1 = (s: S): s is A1 => s.v !== 5
const isLiteral = (s: S): s is Literal => s.v !== 5
const isListA = (xs: readonly S[]): xs is readonly A[] => true
const isHeldA = (h: Held): h is { readonly s: A } => true
export interface Held { readonly s: S }
const tagOfU = (u: U): string => u._tag
const heldTagOf = (h: { readonly s: A }): string => h.s._tag
const firstTag = (xs: readonly A[]): string => xs[0]?._tag ?? "none"
export function spreadTag(s: S): string { if (isA(s)) { const c = { ...s }; return c._tag } return "none" }
export function spreadTagTest(s: S): boolean { if (isA(s)) { const c = { ...s }; return c._tag === "A" } return false }
export function spreadNamed(s: S): string { if (isA(s)) { const d = s; const c = { ...d }; return c._tag } return "none" }
export function spreadGiven(s: S): string { if (isA(s)) { const c = { ...s, _tag: "B" as const }; return c._tag } return "none" }
export function filterTag(xs: readonly S[]): readonly string[] { return xs.filter(isA).map((x) => x._tag) }
export function filterTagTest(xs: readonly S[]): readonly boolean[] { return xs.filter(isA).map((x) => x._tag === "A") }
export function findTag(xs: readonly S[]): string { return xs.find(isA)?._tag ?? "none" }
export function everyTag(xs: readonly S[]): string { let r = ""; if (xs.every(isA)) for (const x of xs) r += x._tag; return r }
export function elementTag(xs: readonly S[]): string { return isListA(xs) ? xs[0]?._tag ?? "none" : "none" }
export function passedList(xs: readonly S[]): string { return isListA(xs) ? firstTag(xs) : "none" }
export function memberTag(p: readonly [S, number]): string { const q = (x: readonly [S, number]): x is readonly [A, number] => true; return q(p) ? p[0]._tag : "none" }
export function memberTagTest(p: readonly [S, number]): boolean { const q = (x: readonly [S, number]): x is readonly [A, number] => true; return q(p) ? p[0]._tag === "A" : false }
export function fieldTag(h: Held): string { return isHeldA(h) ? h.s._tag : "none" }
export function fieldTagTest(h: Held): boolean { return isHeldA(h) ? h.s._tag === "A" : false }
export function fieldNamed(h: Held): string { if (isHeldA(h)) { const c = h; return c.s._tag } return "none" }
export function fieldPassed(h: Held): string { return isHeldA(h) ? heldTagOf(h) : "none" }
export function tagPassed(s: S): string { return isA(s) ? tagOf(s) : "none" }
export function tagWidened(s: S): string { return isA(s) ? tagOfU(s) : "none" }
export function untaggedPassed(s: S): number { return isA(s) ? takesB(s) : 9 }
export function eitherTag(s: S, d: S): string { return isA(s) && isA(d) ? (s.v === 1 ? s : d)._tag : "none" }
export function eitherTagTest(s: S, d: S): boolean { return isA(s) && isA(d) ? (s.v === 1 ? s : d)._tag === "A" : false }
export function eitherPassed(s: S, d: S): string { return isA(s) && isA(d) ? tagOf(s.v === 1 ? s : d) : "none" }
// The claim changes the type of a field as well.
export function changedTag(s: S): string { return isA1(s) ? s._tag : "none" }
export function changedTagTest(s: S): boolean { return isA1(s) ? s._tag === "A" : false }
export function changedPassed(s: S): string { return isA1(s) ? tagOf(s) : "none" }
export function changedNamed(s: S): string { if (isA1(s)) { const c = s; return c._tag } return "none" }
export function changedNamedTest(s: S): boolean { if (isA1(s)) { const c = s; return c._tag === "A" } return false }
export function changedEither(s: S, d: S): string { return isA1(s) && isA1(d) ? (s.v === 1 ? s : d)._tag : "none" }
export function changedChain(s: S | undefined): string { const q = (x: S | undefined): x is A1 | undefined => x?.v !== undefined; return q(s) ? s?._tag ?? "absent" : "none" }
export function changedChainTest(s: S | undefined): boolean { const q = (x: S | undefined): x is A1 | undefined => x?.v !== undefined; return q(s) ? s?._tag === "A" : false }
// A record that holds the tag as a literal, which decides the constructor of the union it lands at.
export function literalPassed(s: S): string { return isLiteral(s) ? tagOfU(s) : "none" }
export function literalNamed(s: S): string { if (isLiteral(s)) { const c = s; return tagOfU(c) } return "none" }
export function literalFilter(xs: readonly S[]): readonly string[] { return xs.filter(isLiteral).map((x) => tagOfU(x)) }
export function literalOr(s: S, d: S): string { return tagOfU(isLiteral(s) ? s : { _tag: "A", v: d.v }) }
interface Deep<T> { readonly h: { readonly list: readonly T[] } }
export function deepTag(m: Deep<S>): string { const q = (x: Deep<S>): x is Deep<A> => true; if (q(m)) { const c = m; return c.h.list[0]?._tag ?? "none" } return "none" }
// A tag that is a boolean, one kind of a union, or absent.
type Outcome = { readonly ok: true; readonly v: number | undefined } | { readonly ok: false; readonly v: number | undefined }
const okOf = (o: Outcome): boolean => o.ok
export function booleanTag(s: { readonly ok: boolean; readonly v: number | undefined }): boolean { const q = (x: { readonly ok: boolean; readonly v: number | undefined }): x is { readonly ok: true; readonly v: number | undefined } => x.v !== 5; return q(s) ? okOf(s) : false }
export interface Sum { readonly _tag: string | number; readonly v: number | undefined }
export function sumTagPassed(s: Sum): string { const q = (x: Sum): x is A => x.v !== 5; return q(s) ? tagOf(s) : "none" }
export function optionalPassed(o: O): string { return isPlainA(o) ? tagOf(o) : "none" }
export function optionalSpread(o: O): string { if (isPlainA(o)) { const c = { ...o }; return c._tag } return "none" }
// The contents are passed on at the type they are stored at: no tag is read.
export function untaggedList(xs: readonly B[]): number { const q = (x: readonly B[]): x is readonly A[] => true; const n = (x: readonly B[]): number => x.length; return q(xs) ? n(xs) : 0 }
// The place holds a union of kinds, and the claim is about its record member.
export function kindField(x: boolean | B): number { return typeof x !== "boolean" && isExtra(x) ? x.v ?? 1 : 9 }
export function kindNamed(x: boolean | B): number { if (typeof x !== "boolean" && isExtra(x)) { const c = x; return c.v ?? 1 } return 9 }
export function kindPassed(x: boolean | B): number { return typeof x !== "boolean" && isExtra(x) ? takesB(x) : 9 }
export function kindReturnedB(x: boolean | B): B | null { return typeof x !== "boolean" && isExtra(x) ? x : null }
export function kindSpread(x: boolean | B): number { if (typeof x !== "boolean" && isExtra(x)) { const c = { ...x, z: 1 }; return c.v ?? 1 } return 9 }
export function kindSame(x: boolean | B): number { const q = (y: boolean | B): y is { readonly v: number | undefined } => true; return q(x) ? x.v ?? 1 : 9 }
export function kindNumber(x: boolean | B): number { const q = (y: B): y is { readonly v: number } => y.v !== 5; if (typeof x !== "boolean" && q(x)) { const c = x; return c.v } return 9 }
export function kindText(x: string | B): number { return typeof x !== "string" && isExtra(x) ? x.v ?? 1 : 9 }
export function kindAssigned(x: boolean | B, n: number): number { if (typeof x !== "boolean" && isExtra(x)) { let c = x; if (n > 1) c = { v: 3, z: 1 }; return c.v ?? 1 } return 9 }
export function kindOption(x: boolean | B | undefined): number { const q = (y: boolean | B | undefined): y is Extra | undefined => true; if (q(x)) { const c = x; return c?.v ?? 1 } return 9 }
export function kindOptionTest(x: boolean | B | undefined): number { const q = (y: boolean | B | undefined): y is Extra | undefined => true; return q(x) ? (x ? 1 : 2) : 9 }
export function kindInField(h: { readonly x: boolean | B }): number { return typeof h.x !== "boolean" && isExtra(h.x) ? h.x.v ?? 1 : 9 }
export function kindTag(x: boolean | S): string { return typeof x !== "boolean" && isA(x) ? x._tag : "none" }
export function kindTagTest(x: boolean | S): boolean { return typeof x !== "boolean" && isA(x) ? x._tag === "A" : false }
export function kindTagNamed(x: boolean | S): string { if (typeof x !== "boolean" && isA(x)) { const c = x; return c._tag } return "none" }
export function kindTagPassed(x: boolean | S): string { return typeof x !== "boolean" && isA(x) ? tagOf(x) : "none" }
export function kindChangedTag(x: boolean | S): string { return typeof x !== "boolean" && isA1(x) ? x._tag : "none" }
export function kindUnionTag(x: boolean | S): string { return typeof x !== "boolean" && isU(x) ? x._tag : "none" }
export function kindFilter(xs: readonly (boolean | S)[]): readonly string[] { const q = (y: boolean | S): y is A => typeof y !== "boolean"; return xs.filter(q).map((x) => x._tag) }
// A union claimed whose record member is another record: the value stays in the union it is stored at.
const isKinds = (y: string | boolean | B): y is string | Extra => typeof y !== "boolean"
export function kindsField(x: string | boolean | B): number { return isKinds(x) ? (typeof x === "string" ? 3 : x.v ?? 1) : 9 }
export function kindsNamed(x: string | boolean | B): number { if (isKinds(x)) { const c = x; return typeof c === "string" ? 3 : c.v ?? 1 } return 9 }
export function kindsAll(x: string | boolean | B): string | boolean | B { if (isKinds(x)) return x; return false }
export function kindsAssigned(x: string | boolean | B, n: number): number { if (isKinds(x)) { let c = x; if (n > 1) c = "s"; return typeof c === "string" ? 3 : c.v ?? 1 } return 9 }
// A tagged union claimed with another type of a field its record has.
type U1 = A1 | { readonly _tag: "B"; readonly v: number | undefined }
const isU1 = (s: S): s is U1 => s.v !== 5
export function changedUnionTag(s: S): string { return isU1(s) ? s._tag : "none" }
export function changedUnionTagTest(s: S): boolean { return isU1(s) ? s._tag === "A" : false }
export function changedUnionNamed(s: S): string { if (isU1(s)) { const c = s; return c._tag } return "none" }
export function changedUnionNamedTest(s: S): boolean { if (isU1(s)) { const c = s; return c._tag === "A" } return false }
// A cast rebuilds the value as well.
export function castPassed(s: S): string { return tagOf(s as A) }
export function castList(xs: readonly S[]): string { return firstTag(xs as readonly A[]) }
export function castMaybe(s: S | undefined): string { const c = s as A | undefined; return c?._tag ?? "none" }
export function castPresent(s: S | undefined): string { return tagOf(s as A) }
export function castTrue(a: A): string { return tagOfU(a as U) }
export function literalOrRight(s: S, d: S): string { return tagOfU(!isLiteral(s) ? { _tag: "A", v: d.v } : s) }
export function testedOr(s: S, d: S): number { const q = (x: S): x is Literal => x.v !== 5; return q(s) ? (s || d ? 1 : 2) : 2 }
export function testedMaybe(s: S | undefined, d: S): number { const q = (x: S | undefined): x is A | undefined => true; return q(s) && (s || d.v === 1) ? 1 : 2 }
// A literal that tells no union apart is a constant of its type: a false claim of it is a failure.
export interface Plain { readonly mode: string; readonly v: number | undefined }
export function plainLiteral(xs: readonly Plain[]): readonly string[] { const q = (x: Plain): x is { readonly mode: "on"; readonly v: number | undefined } => x.v !== 5; return xs.filter(q).map((x) => x.mode) }
// F4: a union of kinds claimed to be one whose record is a variant. The value stays in the union it is stored at, and its tag is checked
// wherever it lands at the union claimed.
type KS = boolean | S
type KA = boolean | A
type HeldKinds<T> = { readonly q: T }
const isKA = (y: KS): y is KA => typeof y === "boolean" || y.v !== 5
const isMaybeKA = (y: KS | undefined): y is KA | undefined => y === undefined || typeof y === "boolean" || y.v !== 5
const isNilKA = (y: KS | null | undefined): y is KA | null | undefined => true
const isHeldKA = (h: HeldKinds<KS>): h is HeldKinds<KA> => true
const isTextA = (y: string | boolean | S): y is string | A => typeof y !== "boolean"
const kaTag = (y: KA): string => (typeof y === "boolean" ? "b" : y._tag)
const kaTagOr = (y: KA | undefined): string => (y === undefined ? "u" : kaTag(y))
const sameKA = (y: KA): KA => y
const kindSize = (y: boolean | B): number => (typeof y === "boolean" ? 0 : y.v ?? 1)
const joined = (xs: readonly string[]): string => { let r = ""; for (const x of xs) r += x; return r }
export function kaPassed(x: KS): string { return isKA(x) ? kaTag(x) : "none" }
export function kaPassedOr(x: KS): string { return isKA(x) ? kaTagOr(x) : "none" }
export function kaMaybe(x: KS | undefined): string { return isMaybeKA(x) ? kaTagOr(x) : "none" }
export function kaNilable(x: KS | null | undefined): string { if (isNilKA(x)) { const c = x; return c === null ? "n" : kaTagOr(c) } return "none" }
export function kaThrough(x: KS): string { return isKA(x) ? kaTag(sameKA(x)) : "none" }
export function kaField(x: KS): string { if (isKA(x)) { const o = { q: x }; return kaTag(o.q) } return "none" }
export function kaOptionalField(x: KS): string { if (isKA(x)) { const o: { readonly q?: KA } = { q: x }; return kaTagOr(o.q) } return "none" }
export function kaList(x: KS): string { if (isKA(x)) { const o = [x]; return joined(o.map(kaTag)) } return "none" }
export function kaTuple(x: KS): string { if (isKA(x)) { const o: readonly [KA, number] = [x, 1]; return kaTag(o[0]) } return "none" }
export function kaMapSet(x: KS): string { if (isKA(x)) { const m = new Map<string, KA>(); m.set("k", x); return kaTagOr(m.get("k")) } return "none" }
export function kaLambda(x: KS): string { const g = (): KA => (isKA(x) ? x : false); return kaTag(g()) }
export function kaAssigned(x: KS): string { let c: KA = true; if (isKA(x)) c = x; return kaTag(c) }
export function kaAnnotated(x: KS): string { if (isKA(x)) { const c: KA = x; return kaTag(c) } return "none" }
export function kaNamed(x: KS): string { if (isKA(x)) { const c = x; return kaTag(c) } return "none" }
export function kaBranch(x: KS, t: boolean): string { const d: KA = true; return isKA(x) ? kaTag(t ? x : d) : "none" }
export function kaBranchTest(x: KS): boolean { const c = isKA(x) ? x : false; return typeof c === "boolean" ? c : c._tag === "A" }
export function kaBranchReturned(x: KS): KS { return isKA(x) ? x : false }
export function kaSubset(x: string | boolean | S): string { const f = (y: string | A): string => (typeof y === "string" ? y : y._tag); return isTextA(x) ? f(x) : "none" }
export function kaFalseKind(x: string | boolean | S): string { const q = (y: string | boolean | S): y is string | A => true; const f = (y: string | A): string => (typeof y === "string" ? y : y._tag); return q(x) ? f(x) : "none" }
export function kaHeld(h: HeldKinds<KS>): string { return isHeldKA(h) ? kaTag(h.q) : "none" }
export function kaHeldNamed(h: HeldKinds<KS>): string { if (isHeldKA(h)) { const c = h; return kaTag(c.q) } return "none" }
export function kaHeldOptional(h: { readonly q?: KS }): string { const q = (x: { readonly q?: KS }): x is { readonly q?: KA } => true; return q(h) ? kaTagOr(h.q) : "none" }
export function kaMember(p: readonly [KS, number]): string { const q = (x: readonly [KS, number]): x is readonly [KA, number] => true; return q(p) ? kaTag(p[0]) : "none" }
export function kaMap(m: ReadonlyMap<string, KS>): string { const q = (x: ReadonlyMap<string, KS>): x is ReadonlyMap<string, KA> => true; return q(m) ? kaTagOr(m.get("k")) : "none" }
export function kaFilter(xs: readonly KS[]): string { return joined(xs.filter(isKA).map(kaTag)) }
export function kaDeep(x: boolean | HeldS): string { const q = (y: boolean | HeldS): y is boolean | { readonly s: A } => true; const f = (y: boolean | { readonly s: A }): string => (typeof y === "boolean" ? "b" : y.s._tag); return q(x) ? f(x) : "none" }
export interface HeldS { readonly s: S }
export function kaCast(x: KS): string { return kaTag(x as KA) }
export function kaCastNamed(x: KS): string { const c = x as KA; return kaTag(c) }
export function kaCastRecord(s: S): string { return kaTag(s as KA) }
export function kaCastList(xs: readonly KS[]): string { return joined((xs as readonly KA[]).map(kaTag)) }
export function kaCastTrue(a: A): string { const x: KA = a; return kaTag(x as KA) }
export function kaCastWider(x: string | S): string { const f = (y: string | boolean | A): string => (typeof y === "string" ? y : kaTag(y)); return f(x as string | boolean | A) }
export function kaCastBeside(p: readonly [string | A, S]): string { const f = (q: readonly [string | boolean | A, A]): string => q[1]._tag; return f(p as readonly [string | boolean | A, A]) }
export function kaCastNoRecord(p: readonly [string | boolean, S]): string { const f = (q: readonly [string | boolean | A, A]): string => q[1]._tag; return f(p as readonly [string | boolean | A, A]) }
// Read where it is stored, whatever its tag is: the value itself, its kind, its truth, and a union that says no tag.
export function kaRead(x: KS): string { return isKA(x) ? (typeof x === "boolean" ? "b" : x._tag) : "none" }
export function kaReturned(x: KS): KS { if (isKA(x)) return x; return false }
export function kaTested(x: KS, t: boolean): number { return isKA(x) ? (x && t ? 1 : 2) : 0 }
export function kaMaybeTested(x: KS | undefined): number { return isMaybeKA(x) ? (x ? 1 : 2) : 0 }
export function kaUntagged(x: KS): number { return isKA(x) ? kindSize(x) : 0 }
export function kaBack(x: KS): string { const f = (y: KS): string => (typeof y === "boolean" ? "b" : y._tag); return isKA(x) ? f(x) : "none" }
// F5: a function claimed to take more is called at what it takes: the tag its parameter says is checked at the call.
export function takesMore(s: S): string { const h = (a: A): string => a._tag; const q = (x: (a: A) => string): x is (b: S) => string => true; return q(h) ? h(s) : "none" }
export function takesMaybe(s: S, t: boolean): string { const g = (a: A): string => a._tag; const h = t ? g : undefined; const q = (x: ((a: A) => string) | undefined): x is ((b: S) => string) | undefined => true; return q(h) ? (h === undefined ? "u" : h(s)) : "none" }
export function takesList(xs: readonly S[]): string { const h = (ys: readonly A[]): string => joined(ys.map((y) => y._tag)); const q = (x: (ys: readonly A[]) => string): x is (ys: readonly S[]) => string => true; return q(h) ? h(xs) : "none" }
export function takesRest(s: S): string { const h = (...ys: readonly A[]): string => joined(ys.map((y) => y._tag)); const q = (x: (...ys: readonly A[]) => string): x is (...ys: readonly S[]) => string => true; return q(h) ? h(s) : "none" }
export function takesKinds(x: KS): string { const h = (y: KA): string => kaTag(y); const q = (z: (y: KA) => string): z is (y: KS) => string => true; return q(h) ? h(x) : "none" }
export function givesKinds(x: KS): string { const h = (): KS => x; const q = (z: () => KS): z is () => KA => true; return q(h) ? kaTag(h()) : "none" }
export function takesFewer(s: S): number { const h = (b: B): number => b.v ?? 1; const g = h as (s: S) => number; return g(s) }
// F6: the argument of `Effect.succeed` and of `Effect.fail` lands at no flow site: it is checked at its own type, as any other value.
const tagOr = (a: A | undefined): string => (a === undefined ? "u" : a._tag)
export function succeedMapped(s: S): Effect.Effect<string> { return isA(s) ? Effect.map(Effect.succeed(s), (a) => tagOf(a)) : Effect.succeed("none") }
export function succeedTest(s: S): Effect.Effect<boolean> { return isA(s) ? Effect.map(Effect.succeed(s), (a) => a._tag === "A") : Effect.succeed(false) }
export function succeedYielded(s: S): Effect.Effect<string> { return Effect.gen(function* () { if (isA(s)) { const c = yield* Effect.succeed(s); return tagOf(c) } return "none" }) }
export function succeedInCallback(s: S): Effect.Effect<string> { return isA(s) ? Effect.map(Effect.flatMap(Effect.succeed(1), (n) => Effect.succeed(s)), (a) => tagOf(a)) : Effect.succeed("none") }
export function succeedField(h: HeldKinds<S>): Effect.Effect<string> { return isA(h.q) ? Effect.map(Effect.succeed(h.q), (a) => tagOf(a)) : Effect.succeed("none") }
export function succeedNamed(s: S): Effect.Effect<string> { if (isA(s)) { const c = s; return Effect.map(Effect.succeed(c), (a) => tagOf(a)) } return Effect.succeed("none") }
export function succeedMaybe(s: S | undefined): Effect.Effect<string> { return isMaybeA(s) ? Effect.map(Effect.succeed(s), (a) => tagOr(a)) : Effect.succeed("none") }
export function succeedKinds(x: KS): Effect.Effect<string> { return isKA(x) ? Effect.map(Effect.succeed(x), (y) => kaTag(y)) : Effect.succeed("none") }
export function succeedAll(s: S): Effect.Effect<string> { return isA(s) ? Effect.map(Effect.all([Effect.succeed(s), Effect.succeed(1)]), (p) => tagOf(p[0])) : Effect.succeed("none") }
export function failCaught(s: S): Effect.Effect<string> { if (isA(s)) { const e: Effect.Effect<string, A> = Effect.fail(s); return Effect.catch(e, (a) => Effect.succeed(tagOf(a))) } return Effect.succeed("none") }
export function failYielded(s: S): Effect.Effect<string, A> { return Effect.gen(function* () { if (isA(s)) { yield* Effect.fail(s) } return "none" }) }
interface Labels { readonly label: (a: A) => Effect.Effect<string> }
export const LabelsTag = Context.Service<Labels>("test/Labels")
export function portPassed(s: S): Effect.Effect<string, never, Labels> { return Effect.gen(function* () { const labels = yield* LabelsTag; if (isA(s)) return yield* labels.label(s); return "none" }) }
// F7: the argument of a library call whose parameters no table types.
export function ofTagged(s: S): string { return isA(s) ? Array.of(s)[0]?._tag ?? "x" : "none" }
export function ofSecond(s: S): string { const a: A = { _tag: "A", v: 2 }; return isA(s) ? Array.of(a, s)[1]?._tag ?? "x" : "none" }
export function ofMaybe(s: S | undefined): string { return isMaybeA(s) ? Array.of(s)[0]?._tag ?? "x" : "none" }
export function ofKinds(x: KS): string { return isKA(x) ? kaTagOr(Array.of(x)[0]) : "none" }
export function switched(x: KS): number { if (isKA(x)) { switch (x) { case true: return 1; default: return 2 } } return 0 }
// A value that lands nowhere is not checked: one that is dropped, or only asked for its nil or its truth.
export function dropped(b: B): number { if (isExtra(b)) { b; return b.v ?? 1 } return 0 }
export function nilTested(b: B | undefined): number { return isMaybe(b) ? (b === undefined ? 1 : !b ? 2 : 3) : 0 }
// F8: `a && b` yields `a` only when it is falsy: the nil, `false`, "", 0 or NaN, and never the record, so nothing is asked of its tag there.
const isText = (y: string | S): y is string | A => typeof y === "string" || y.v !== 5
const isNumber = (y: number | S): y is number | A => typeof y === "number" || y.v !== 5
const textTag = (y: string | A): string => (typeof y === "string" ? "t" + y : y._tag)
const positive = (n: number): boolean => { if (n === 9) throw new Error("x"); return n > 0 }
const given: A = { _tag: "A", v: 7 }
export function andKinds(x: KS): string { if (isKA(x)) { const c = x && x; return kaTag(c) } return "none" }
export function andText(x: string | S): string { if (isText(x)) { const c = x && x; return textTag(c) } return "none" }
export function andNumber(x: number | S): string { if (isNumber(x)) { const c = x && x; return typeof c === "number" ? (c === 0 ? "zero" : "n") : c._tag } return "none" }
export function andMaybe(x: KS | undefined): string { if (isMaybeKA(x)) { const c = x && x; return kaTagOr(c) } return "none" }
export function andThrice(x: KS): string { if (isKA(x)) { const c = x && x && x; return kaTag(c) } return "none" }
export function andPassed(x: KS): string { return isKA(x) ? kaTag(x && x) : "none" }
export function andReturned(x: KS): KS { if (isKA(x)) return x && x; return false }
export function andReturnedBranch(x: KS): KS { return isKA(x) ? x && x : false }
export function andSucceed(x: KS): Effect.Effect<string> { return isKA(x) ? Effect.map(Effect.succeed(x && x), (y) => kaTag(y)) : Effect.succeed("none") }
export function andDropped(x: KS): number { if (isKA(x)) { x && x; return 1 } return 0 }
export function andTested(x: KS): number { return isKA(x) ? (x && x ? 1 : 2) : 0 }
export function andFallible(x: KS, y: KS, n: number): string { return isKA(x) && isKA(y) ? kaTag(x && (positive(n) ? y : x)) : "none" }
export function andFalseKind(x: string | boolean | S): string { const q = (y: string | boolean | S): y is string | A => true; if (q(x)) { const c = x && x; return textTag(c) } return "none" }
export function andLackedKind(x: string | boolean | S, d: string | A): string { const q = (y: string | boolean | S): y is string | A => true; if (q(x)) { const c = x && d; return textTag(c) } return "none" }
export function andAfter(s: S | undefined): string { if (isMaybeA(s)) { const c = s && given; return c?._tag ?? "u" } return "none" }
export function andBefore(d: A | undefined, s: S): string { if (isA(s)) { const c = d && s; return c?._tag ?? "u" } return "none" }
export function andBeforeAdded(d: Extra | undefined, b: B): number { if (isExtra(b)) { const c = d && b; return c?.v ?? 0 } return 9 }
export function andLeftFallible(s: S | undefined, n: number): string { if (isMaybeA(s)) { const c = (positive(n) ? s : undefined) && given; return c?._tag ?? "u" } return "none" }
export function andAlways(s: S): string { if (isA(s)) { const c = s && given; return c._tag } return "none" }
// F9: a dropped value of two records is no Lean value where neither arm is bound.
export function droppedPure(s: S, n: number): number { if (isA(s)) { n > 0 ? s : given; positive(n) ? s : given; return 1 } return 0 }
export function droppedOne(s: S | undefined, d: S): number { if (isMaybeA(s) && isA(d)) { s ? s : d; return 1 } return 0 }

// T-P6-244: the one property the model gives a type that is no record, also after a predicate that claims another field of it.
type Lit = "a" | "bcd"
enum Level { Low = "a", High = "bcd" }
type Named<T> = T & { readonly z: number }
export function litLength(x: Lit): number { return x.length }
export function litLengthChain(x: Lit | undefined): number { return x?.length ?? 9 }
export function litLengthClaimed(x: Lit): number { const q = (x: Lit): x is Named<Lit> => x === "a"; return q(x) ? x.length : 9 }
export function oneLength(x: "bcd"): number { return x.length }
export function levelLength(x: Level): number { return x.length }
export function levelLengthClaimed(x: Level): number { const q = (x: Level): x is Named<Level> => true; return q(x) ? x.length : 9 }
export function textLengthClaimed(s: string): number { const q = (x: string): x is Named<string> => x !== ""; return q(s) ? s.length : 9 }
export function textLengthChain(s: string | undefined): number { const q = (x: string | undefined): x is Named<string> | undefined => true; return q(s) ? s?.length ?? 9 : 8 }
export function listLengthClaimed(xs: readonly number[]): number { const q = (x: readonly number[]): x is Named<readonly number[]> => true; return q(xs) ? xs.length : 9 }
export function listElementClaimed(xs: readonly number[]): number { const q = (x: readonly number[]): x is Named<readonly number[]> => true; return q(xs) ? xs[0] ?? 9 : 8 }
export function setSizeClaimed(x: ReadonlySet<string>): number { const q = (x: ReadonlySet<string>): x is Named<ReadonlySet<string>> => true; return q(x) ? x.size : 9 }
export function setSizeChain(x: ReadonlySet<string> | undefined): number { const q = (x: ReadonlySet<string> | undefined): x is Named<ReadonlySet<string>> | undefined => true; return q(x) ? x?.size ?? 9 : 8 }
export function mapSizeClaimed(x: ReadonlyMap<string, number>): number { const q = (x: ReadonlyMap<string, number>): x is Named<ReadonlyMap<string, number>> => true; return q(x) ? x.size : 9 }
export function mapSizeChain(x: ReadonlyMap<string, number> | undefined): number { return x?.size ?? 9 }
export function textElementClaimed(s: string): string { const q = (x: string): x is Named<string> => true; return q(s) ? s[0] ?? "none" : "" }
// The computation holds the record it is given (T-P6-225).
export function succeedShared(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed(b), (x) => x.v ?? 1) : Effect.succeed(0) }
export function succeedMember(x: boolean | B): Effect.Effect<number> { return typeof x !== "boolean" && isExtra(x) ? Effect.map(Effect.succeed(x), (y) => y.v ?? 1) : Effect.succeed(0) }
export function succeedList(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed([b]), (xs) => xs.length) : Effect.succeed(0) }
export function succeedChained(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.flatMap(Effect.map(Effect.succeed(1), () => b), (x) => Effect.succeed(x.v ?? 1)) : Effect.succeed(0) }
export function succeedBound(b: B): Effect.Effect<number> { return Effect.gen(function* () { if (isExtra(b)) { const c = yield* Effect.succeed(b); return c.v ?? 1 } return 0 }) }
