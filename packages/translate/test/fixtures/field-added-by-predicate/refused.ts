/** T-P6-223: each exported function uses a field that a type predicate adds to a record, and that the record its value is stored as
 * does not declare: refused, whatever reads it. `kept` is emitted beside them. */
interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isAdded = (b: B): b is B & { readonly z: number } => b.v !== 5
const isExtra = (b: B): b is Extra => b.v !== 5
const isUnknown = (b: B): b is B & { readonly z: unknown } => b.v !== 5
const isOptional = (b: B): b is B & { readonly z?: number } => b.v !== 5
const isOther = (b: B): b is { readonly v: number; readonly z: number } => b.v !== undefined
const isMaybe = (b: B | undefined): b is Extra | undefined => true
const takesExtra = (b: Extra): number => b.z
export function kept(b: B): number { return isAdded(b) ? b.v ?? 1 : 9 }
export function parameter(b: B): number { return isAdded(b) ? b.z : 0 }
export function namedRecord(b: B): number { return isExtra(b) ? b.z : 0 }
export function local(n: number): number { const b: B = { v: n }; return isExtra(b) ? b.z : 0 }
export function nested(h: { readonly b: B }): number { return isExtra(h.b) ? h.b.z : 0 }
export function nestedClaim(h: { readonly b: B }): number { const q = (x: { readonly b: B }): x is { readonly b: Extra } => true; return q(h) ? h.b.z : 0 }
export function element(xs: readonly B[]): number { const b = xs[0]; return b !== undefined && isExtra(b) ? b.z : 0 }
export function member(p: readonly [B, number]): number { return isExtra(p[0]) ? p[0].z : 0 }
export function loop(xs: readonly B[]): number { let n = 0; for (const x of xs) if (isExtra(x)) n += x.z; return n }
export function chain(b: B | undefined): number { return isMaybe(b) ? b?.z ?? 1 : 0 }
export function asserted(b: B | undefined): number { return isMaybe(b) ? b!.z : 0 }
export function unknownField(b: B): number { return isUnknown(b) && typeof b.z === "number" ? b.z : 0 }
export function optionalField(b: B): number { return isOptional(b) ? b.z ?? 1 : 0 }
export function besideAnother(b: B): number { return isOther(b) ? b.z : 0 }
export function byKey(b: B): number { return isExtra(b) ? b["z"] : 0 }
export function destructured(b: B): number { if (isExtra(b)) { const { z } = b; return z } return 0 }
export function closure(b: B): number { if (isExtra(b)) { const f = (): number => b.z; return f() } return 0 }
export function named(b: B): number { if (isExtra(b)) { const c = b; const d = c; return d.z } return 0 }
export function namedElement(xs: readonly B[]): number { if (xs[0] !== undefined && isExtra(xs[0])) { const c = xs[0]; return c.z } return 0 }
export function assigned(b: B): number { if (isExtra(b)) { let c = b; c = { v: 1, z: 2 }; return c.z } return 0 }
export function orNull(b: B): number { const c = isExtra(b) ? b : null; return c?.z ?? 0 }
export function either(b: B, d: B): number { return isExtra(b) && isExtra(d) ? (b.v === 1 ? b : d).z : 0 }
// The value itself lands where the field is declared.
export function passed(b: B): number { return isExtra(b) ? takesExtra(b) : 0 }
export function returned(b: B): Extra | null { return isExtra(b) ? b : null }
export function retyped(b: B): number { if (isExtra(b)) { const c: { readonly z: number } = b; return c.z } return 0 }
export function retypedElement(xs: readonly B[]): number { if (xs[0] !== undefined && isExtra(xs[0])) { const c: { readonly z: number } = xs[0]; return 1 } return 0 }
export function intoLocal(b: B): number { let c: Extra = { v: 1, z: 2 }; if (isExtra(b)) c = b; return c.v ?? 0 }
export function intoField(b: B): number { if (isExtra(b)) { const o: { readonly e: Extra } = { e: b }; return o.e.v ?? 0 } return 0 }
export function intoList(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
export function intoKinds(b: B, f: boolean): boolean | Extra { return isExtra(b) ? b : f }
export function thrown(b: B): number { if (isExtra(b)) throw b; return 0 }
export function spread(b: B): number { if (isExtra(b)) { const c = { ...b, w: 1 }; return c.w } return 0 }
export const constant: number = isExtra({ v: 1 }) ? 1 : 0
const K: B = { v: 1 }
export const ofConstant: number = isExtra(K) ? K.z : 0
export const constantRecord: Extra | null = isExtra(K) ? K : null
// One branch is the record, and the other is not.
export function mixed(b: B, d: Extra): number { const c = isExtra(b) ? b : d; return c.v ?? 0 }
export function mixedLeft(b: B, d: Extra | undefined): number { if (isExtra(b)) { const c = d && b; return c?.v ?? 0 } return 0 }
// The tag of a variant, or of a tagged union.
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
interface S { readonly _tag: string; readonly v: number | undefined }
const isA = (b: B): b is A => b.v !== 5
const isU = (b: B): b is U => b.v !== 5
const isTaggedU = (s: S): s is U => s.v !== 5
const tagOfA = (a: A): string => a._tag
const tagOfU = (u: U): string => u._tag
export function tag(b: B): string { return isA(b) ? b._tag : "" }
export function tagTest(b: B): boolean { return isA(b) ? b._tag === "A" : false }
export function tagPassed(b: B): string { return isA(b) ? tagOfA(b) : "" }
export function tagWidened(b: B): string { return isA(b) ? tagOfU(b) : "" }
export function unionTag(b: B): string { return isU(b) ? b._tag : "" }
export function unionTagTest(b: B): boolean { return isU(b) && b._tag === "A" }
export function unionReturned(b: B): U | null { return isU(b) ? b : null }
export function otherUnion(s: S): string { return isTaggedU(s) ? tagOfU(s) : "" }
// No record at all, and a record that keeps the keys of another member (T-P6-160): `z` is no key of either.
export function ofText(s: string): number { const q = (x: string): x is string & { readonly z: number } => true; return q(s) ? s.z : 0 }
export function ofList(xs: readonly number[]): number { const q = (x: readonly number[]): x is readonly number[] & { readonly z: number } => true; return q(xs) ? xs.z : 0 }
type Open = { readonly date: number; readonly time: number } | { readonly date: number } | { readonly time: number }
export function ofOpen(o: Open): number { const q = (x: Open): x is Open & { readonly z: number } => true; return q(o) ? o.z : 0 }
export function ofOpenBranch(o: Open, p: Open, f: boolean): number { const q = (x: Open): x is Open & { readonly z: number } => true; return q(o) && q(p) ? (f ? o : p).z : 0 }
// The tag of a variant the value is rebuilt as, where the stored record has none: a spread, the contents of a list, a tuple, a record
// and a function, and a claim that changes a field too.
type A1 = { readonly _tag: "A"; readonly v: number }
const isTaggedA = (s: S): s is A => s.v !== 5
const isA1 = (b: B): b is A1 => b.v !== 5
const isListA = (xs: readonly B[]): xs is readonly A[] => true
const isHeldA = (h: { readonly s: B }): h is { readonly s: A } => true
const lengthOf = (xs: readonly A[]): number => xs.length
const heldTagOf = (h: { readonly s: A }): string => h.s._tag
export function spreadTag(b: B): string { if (isA(b)) { const c = { ...b }; return c._tag } return "" }
export function spreadTagTest(b: B): boolean { if (isA(b)) { const c = { ...b }; return c._tag === "A" } return false }
export function filterTag(xs: readonly B[]): readonly string[] { return xs.filter(isA).map((x) => x._tag) }
export function findTag(xs: readonly B[]): string { return xs.find(isA)?._tag ?? "" }
export function everyTag(xs: readonly B[]): string { let r = ""; if (xs.every(isA)) for (const x of xs) r += x._tag; return r }
export function listNamed(xs: readonly B[]): string { if (isListA(xs)) { const c = xs; return c[0]?._tag ?? "" } return "" }
export function listPassed(xs: readonly B[]): number { return isListA(xs) ? lengthOf(xs) : 0 }
export function memberTag(p: readonly [B, number]): string { const q = (x: readonly [B, number]): x is readonly [A, number] => true; return q(p) ? p[0]._tag : "" }
export function fieldTag(h: { readonly s: B }): string { return isHeldA(h) ? h.s._tag : "" }
export function fieldTagTest(h: { readonly s: B }): boolean { return isHeldA(h) ? h.s._tag === "A" : false }
export function fieldNamed(h: { readonly s: B }): string { if (isHeldA(h)) { const c = h; return c.s._tag } return "" }
export function fieldPassed(h: { readonly s: B }): string { return isHeldA(h) ? heldTagOf(h) : "" }
export function resultTag(b: B): string { const f = (): B => b; const q = (x: () => B): x is () => A => true; return q(f) ? f()._tag : "" }
export function changedTag(b: B): string { return isA1(b) ? b._tag : "" }
export function changedTagTest(b: B): boolean { return isA1(b) ? b._tag === "A" : false }
export function changedPassed(b: B): string { return isA1(b) ? tagOfA(b) : "" }
export function changedNamed(b: B): string { if (isA1(b)) { const c = b; return c._tag } return "" }
interface Deep<T> { readonly h: { readonly list: readonly T[] } }
export function deepTag(m: Deep<B>): string { const q = (x: Deep<B>): x is Deep<A> => true; if (q(m)) { const c = m; return c.h.list[0]?._tag ?? "" } return "" }
export function eitherLess(s: S): string { const a: A = { _tag: "A", v: 1 }; const c = isTaggedA(s) ? s : a; return c._tag }
// The place holds a union of kinds, and the claim is about its record member.
export function kindField(x: boolean | B): number { return typeof x !== "boolean" && isExtra(x) ? x.z : 0 }
export function kindNamed(x: string | B): number { if (typeof x !== "string" && isExtra(x)) { const c = x; return c.z } return 0 }
export function kindPassed(x: boolean | B): number { return typeof x !== "boolean" && isExtra(x) ? takesExtra(x) : 0 }
export function kindLanded(x: boolean | B): Extra | null { return typeof x !== "boolean" && isExtra(x) ? x : null }
const takesKinds = (x: string | Extra): number => (typeof x === "string" ? 3 : x.v ?? 1)
export function kindsPassed(x: string | boolean | B): number { const q = (y: string | boolean | B): y is string | Extra => typeof y !== "boolean"; return q(x) ? takesKinds(x) : 0 }
export function mapTag(m: ReadonlyMap<string, B>): string { const q = (x: ReadonlyMap<string, B>): x is ReadonlyMap<string, A> => true; return q(m) ? m.get("k")?._tag ?? "" : "" }
export function resultNamed(b: B): string { const f = (): B => b; const q = (x: () => B): x is () => A => true; if (q(f)) { const g = f; return g()._tag } return "" }
// Inside a variant of a union that is narrowed, and between two records that hold themselves.
type V = { readonly _tag: "X"; readonly b: B } | { readonly _tag: "Y"; readonly n: number }
const isVA = (u: V): u is { readonly _tag: "X"; readonly b: A } => u._tag === "X"
const isVMore = (u: V): u is { readonly _tag: "X"; readonly b: A; readonly z: number } => u._tag === "X"
export function variantInside(u: V): string { return isVA(u) ? u.b._tag : "" }
export function variantInsideNamed(u: V): string { if (isVA(u)) { const c = u; return c.b._tag } return "" }
export function memberInside(u: V): string { return isVMore(u) ? u.b._tag : "" }
type VA = { readonly _tag: "X"; readonly b: A } | { readonly _tag: "Y"; readonly n: number }
const isWholeVA = (u: V): u is VA => true
const insideOf = (u: VA): string => (u._tag === "X" ? u.b._tag : "")
export function unionInside(u: V): string { return isWholeVA(u) ? insideOf(u) : "" }
export function unionInsideNamed(u: V): string { if (isWholeVA(u) && u._tag === "X") { const c = u; return c.b._tag } return "" }
interface Tree { readonly v: number; readonly kids: readonly Tree[] }
interface Bush { readonly v: number; readonly kids: readonly Bush[] }
export function castRecursive(t: Tree): Bush { return t as Bush }
