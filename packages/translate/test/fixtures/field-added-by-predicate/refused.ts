/** T-P6-223: each exported function uses a field that a type predicate adds to a record, and that the record its value is stored as
 * does not declare: refused, whatever reads it. `kept` is emitted beside them. */
import { Context, Effect } from "effect"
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
// A union of kinds claimed to be one whose record is a variant, or has another field, where the stored record says no tag.
type KB = boolean | B
type KA = boolean | A
type KS = boolean | S
const isKA = (y: KB): y is KA => true
const kindTag = (y: KA): string => (typeof y === "boolean" ? "b" : y._tag)
export function kaPassed(x: KB): string { return isKA(x) ? kindTag(x) : "" }
export function kaNamed(x: KB): string { if (isKA(x)) { const c = x; return kindTag(c) } return "" }
export function kaAnnotated(x: KB): string { if (isKA(x)) { const c: KA = x; return kindTag(c) } return "" }
export function kaAssigned(x: KB): string { let c: KA = true; if (isKA(x)) c = x; return kindTag(c) }
export function kaBranch(x: KB): KB { return isKA(x) ? x : false }
export function kaInField(x: KB): string { if (isKA(x)) { const o = { q: x }; return kindTag(o.q) } return "" }
export function kaHeld(h: { readonly q: KB }): string { const q = (y: { readonly q: KB }): y is { readonly q: KA } => true; return q(h) ? kindTag(h.q) : "" }
export function kaFilter(xs: readonly KB[]): readonly string[] { return xs.filter(isKA).map(kindTag) }
export function kaMember(p: readonly [KB, number]): string { const q = (y: readonly [KB, number]): y is readonly [KA, number] => true; return q(p) ? kindTag(p[0]) : "" }
export function kaCast(x: KB): string { return kindTag(x as KA) }
export function kaCastNamed(x: KB): string { const c = x as KA; return kindTag(c) }
export function kaCastRecord(b: B): string { return kindTag(b as KA) }
type KZ = boolean | { readonly v: number | undefined; readonly z?: number }
const zOf = (y: KZ): number => (typeof y === "boolean" ? 0 : y.z ?? 1)
export function kindsOptional(x: KB): number { const q = (y: KB): y is KZ => true; return q(x) ? zOf(x) : 0 }
// A function reads its parameter at the type it declares: it is no function of a parameter that does not say the tag.
const show = (a: A): string => `t:${a._tag}`
export function fnCast(b: B): string { const g = show as (b: B) => string; return g(b) }
export function fnCastTagged(s: S): string { const g = show as (s: S) => string; return g(s) }
export function fnClaimed(b: B): string { const h = (a: A): string => a._tag; const q = (x: (a: A) => string): x is (b: B) => string => true; return q(h) ? h(b) : "" }
export function fnNamed(s: S): string { const h = (a: A): string => a._tag; const q = (x: (a: A) => string): x is (s: S) => string => true; if (q(h)) { const g = h; return g(s) } return "" }
export function fnSecond(s: S): string { const h = (n: number, a: A): string => `${n}${a._tag}`; const g = h as (n: number, s: S) => string; return g(1, s) }
export function fnKinds(x: KS): string { const g = kindTag as (y: KS) => string; return g(x) }
export function fnMapped(xs: readonly S[]): readonly string[] { return xs.map(show as (s: S) => string) }
export function fnResult(s: S): string { const h = (): S => s; const g = h as () => A; return g()._tag }
export function fnRest(s: S): string { const h = (...ys: readonly A[]): number => ys.length; const g = h as (...ys: readonly S[]) => number; return `${g(s)}` }
export function fnRestInto(s: S): string { const h = (...ys: readonly A[]): number => ys.length; const g = h as (y: S, z: S) => number; return `${g(s, s)}` }
export function fnRestFixed(s: S): string { const h = (a: A, ...ns: readonly number[]): string => `${a._tag}${ns.length}`; const g = h as (s: S, ...ns: readonly number[]) => string; return g(s, 1) }
// The variants of a tagged union, and the value of a computation, cast to ones that say another tag inside.
type VS = { readonly _tag: "X"; readonly b: S } | { readonly _tag: "Y"; readonly n: number }
type WA = { readonly _tag: "X"; readonly b: A } | { readonly _tag: "Y"; readonly n: number }
export function armCast(u: VS): string { const c = u as { readonly _tag: "X"; readonly b: A }; return c.b._tag }
export function variantCast(s: S): string { const x: { readonly _tag: "X"; readonly b: S } = { _tag: "X", b: s }; const c = x as WA; return c._tag === "X" ? c.b._tag : "" }
const computed = (s: S): Effect.Effect<S> => Effect.succeed(s)
export function effectCast(s: S): Effect.Effect<string> { return Effect.map(computed(s) as Effect.Effect<A>, (a) => a._tag) }
export function effectClaimed(s: S): Effect.Effect<string> { const e = computed(s); const q = (x: Effect.Effect<S>): x is Effect.Effect<A> => true; return q(e) ? Effect.map(e, (a) => a._tag) : Effect.succeed("") }
export function unionCast(s: S): string { return tagOfU(s as U) }
// The argument of a call that no flow site types: a row of the Effect adapter, and a library call.
const isTagged = (b: B): b is A => b.v !== 5
export function succeedAdded(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed(b), (x) => x.z) : Effect.succeed(0) }
export function succeedShared(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed(b), (x) => x.v ?? 1) : Effect.succeed(0) }
export function succeedTag(b: B): Effect.Effect<string> { return isTagged(b) ? Effect.map(Effect.succeed(b), (a) => tagOfA(a)) : Effect.succeed("") }
export function succeedYielded(b: B): Effect.Effect<string> { return Effect.gen(function* () { if (isTagged(b)) { const c = yield* Effect.succeed(b); return tagOfA(c) } return "" }) }
export function succeedInCallback(b: B): Effect.Effect<string> { return isTagged(b) ? Effect.map(Effect.flatMap(Effect.succeed(1), (n) => Effect.succeed(b)), (a) => tagOfA(a)) : Effect.succeed("") }
export function succeedNamed(b: B): Effect.Effect<string> { if (isTagged(b)) { const c = b; return Effect.map(Effect.succeed(c), (a) => tagOfA(a)) } return Effect.succeed("") }
export function succeedEither(b: B, t: boolean): Effect.Effect<string> { return isTagged(b) ? Effect.map(Effect.succeed(t ? b : b), (a) => tagOfA(a)) : Effect.succeed("") }
export function succeedKinds(x: KB): Effect.Effect<string> { return isKA(x) ? Effect.map(Effect.succeed(x), (y) => kindTag(y)) : Effect.succeed("") }
export function succeedMember(x: KB): Effect.Effect<number> { return typeof x !== "boolean" && isExtra(x) ? Effect.map(Effect.succeed(x), (y) => y.v ?? 1) : Effect.succeed(0) }
export function failTag(b: B): Effect.Effect<never, A> | null { return isTagged(b) ? Effect.fail(b) : null }
export function failAdded(b: B): Effect.Effect<never, Extra> | null { return isExtra(b) ? Effect.fail(b) : null }
interface Labels { readonly label: (a: A) => Effect.Effect<string>; readonly size: (x: Extra) => Effect.Effect<string> }
export const LabelsTag = Context.Service<Labels>("test/Labels")
export function portTag(b: B): Effect.Effect<string, never, Labels> { return Effect.gen(function* () { const labels = yield* LabelsTag; if (isTagged(b)) return yield* labels.label(b); return "" }) }
export function portAdded(b: B): Effect.Effect<string, never, Labels> { return Effect.gen(function* () { const labels = yield* LabelsTag; if (isExtra(b)) return yield* labels.size(b); return "" }) }
export function ofAdded(b: B): number { return isExtra(b) ? Array.of(b)[0]?.z ?? 1 : 0 }
export function ofTag(b: B): string { return isTagged(b) ? Array.of(b)[0]?._tag ?? "x" : "" }
// A value of two records that lands nowhere is still one Lean value: dropped by a statement that binds it, tested, compared, and the
// left operand of a `&&`.
const isMaybeTagged = (s: S | undefined): s is A | undefined => s === undefined || s.v !== 5
const given: A = { _tag: "A", v: 7 }
export function droppedBranch(s: S | undefined): number { if (isMaybeTagged(s)) { s ? s : given; return 1 } return 0 }
export function droppedOr(s: S | undefined): number { if (isMaybeTagged(s)) { s || given; return 1 } return 0 }
export function droppedNested(s: S | undefined, t: boolean): number { if (isMaybeTagged(s)) { t && (s ? s : given); return 1 } return 0 }
export function testedBranch(s: S | undefined): number { if (isMaybeTagged(s)) { if (s ? s : given) return 1; return 2 } return 0 }
export function comparedBranch(s: S | undefined): number { if (isMaybeTagged(s)) { return (s ? s : given) === undefined ? 1 : 2 } return 0 }
export function andLeftBranch(s: S | undefined, d: A | undefined, t: boolean): string { if (isMaybeTagged(s)) { const c = (t ? s : d) && given; return c?._tag ?? "u" } return "" }
export function andUntagged(x: KB): string { return isKA(x) ? kindTag(x && x) : "" }

// T-P6-244: a field claimed of a value that is no record. `toBool` and `size` are names Lean has in the namespace of a type.
type Lit = "a" | "b"
enum Level { Low = "a", High = "b" }
const enum Fixed { Low = "a", High = "b" }
interface Truth { readonly toBool: boolean }
interface Sized { readonly length: number }
interface LaterDate extends Date { readonly z: number }
interface NamedSet extends ReadonlySet<string> { readonly z: number }
export function litTruth(x: Lit): boolean { const q = (x: Lit): x is Lit & Truth => x === "a"; return q(x) ? x.toBool : false }
export function litOther(x: Lit): number { const q = (x: Lit): x is Lit & { readonly z: number } => true; return q(x) ? x.z : 0 }
export function litSize(x: Lit): number { const q = (x: Lit): x is Lit & { readonly size: number } => true; return q(x) ? x.size : 0 }
export function litChain(x: Lit | undefined): boolean { const q = (x: Lit | undefined): x is (Lit & Truth) | undefined => true; return q(x) ? x?.toBool ?? false : false }
export function litNull(x: Lit | null): boolean { const q = (x: Lit | null): x is (Lit & Truth) | null => true; return q(x) ? x?.toBool ?? false : false }
export function litBothNils(x: Lit | null | undefined): boolean { const q = (x: Lit | null | undefined): x is (Lit & Truth) | null | undefined => true; return q(x) ? x?.toBool ?? false : false }
export function litTested(x: Lit): number { const q = (x: Lit): x is Lit & Truth => true; return q(x) && x.toBool ? 1 : 0 }
export function litEither(x: Lit, y: Lit, f: boolean): boolean { const q = (x: Lit): x is Lit & Truth => true; return q(x) && q(y) ? (f ? x : y).toBool : false }
export function litClosure(x: Lit): boolean { const q = (x: Lit): x is Lit & Truth => true; if (q(x)) { const f = (): boolean => x.toBool; return f() } return false }
export function litAsserted(x: Lit): boolean { const q: (x: Lit) => asserts x is Lit & Truth = (x) => {}; q(x); return x.toBool }
export function litOfText(x: string): boolean { const q = (x: string): x is Lit & Truth => true; return q(x) ? x.toBool : false }
export function oneTruth(x: "a"): boolean { const q = (x: "a"): x is "a" & Truth => true; return q(x) ? x.toBool : false }
export function oneNumberLength(x: 1): number { const q = (x: 1): x is 1 & Sized => true; return q(x) ? x.length : 0 }
export function levelTruth(x: Level): boolean { const q = (x: Level): x is Level & Truth => true; return q(x) ? x.toBool : false }
export function levelOther(x: Level): number { const q = (x: Level): x is Level & { readonly z: number } => true; return q(x) ? x.z : 0 }
export function levelChain(x: Level | undefined): boolean { const q = (x: Level | undefined): x is (Level & Truth) | undefined => true; return q(x) ? x?.toBool ?? false : false }
export function fixedTruth(x: Fixed): boolean { const q = (x: Fixed): x is Fixed & Truth => true; return q(x) ? x.toBool : false }
export function dateOther(x: Date): number { const q = (x: Date): x is Date & { readonly z: number } => true; return q(x) ? x.z : 0 }
export function dateChain(x: Date | undefined): number { const q = (x: Date | undefined): x is (Date & { readonly z: number }) | undefined => true; return q(x) ? x?.z ?? 0 : 0 }
export function dateLoop(xs: readonly Date[]): number { const q = (x: Date): x is Date & { readonly z: number } => true; let n = 0; for (const x of xs) if (q(x)) n += x.z; return n }
export function dateLength(x: Date): number { const q = (x: Date): x is Date & Sized => true; return q(x) ? x.length : 0 }
export function dateSize(x: Date): number { const q = (x: Date): x is Date & { readonly size: number } => true; return q(x) ? x.size : 0 }
export function dateKey(x: Date): number { const q = (x: Date): x is Date & { readonly z: number } => true; return q(x) ? x["z"] : 0 }
export function dateLater(x: Date): number { const q = (x: Date): x is LaterDate => true; return q(x) ? x.z : 0 }
export function setOther(x: ReadonlySet<string>): number { const q = (x: ReadonlySet<string>): x is ReadonlySet<string> & { readonly z: number } => true; return q(x) ? x.z : 0 }
export function setChain(x: ReadonlySet<string> | undefined): number { const q = (x: ReadonlySet<string> | undefined): x is (ReadonlySet<string> & { readonly z: number }) | undefined => true; return q(x) ? x?.z ?? 0 : 0 }
export function setLength(x: ReadonlySet<string>): number { const q = (x: ReadonlySet<string>): x is ReadonlySet<string> & Sized => true; return q(x) ? x.length : 0 }
export function setKey(x: ReadonlySet<string>): number { const q = (x: ReadonlySet<string>): x is ReadonlySet<string> & { readonly z: number } => true; return q(x) ? x["z"] : 0 }
export function setKeyChain(x: ReadonlySet<string> | undefined): number { const q = (x: ReadonlySet<string> | undefined): x is (ReadonlySet<string> & { readonly z: number }) | undefined => true; return q(x) ? x?.["z"] ?? 0 : 0 }
export function setNamed(x: ReadonlySet<string>): number { const q = (x: ReadonlySet<string>): x is NamedSet => true; return q(x) ? x.z : 0 }
export function listKey(xs: readonly number[]): number { const q = (x: readonly number[]): x is readonly number[] & { readonly z: number } => true; return q(xs) ? xs["z"] : 0 }
export function textKey(s: string): number { const q = (x: string): x is string & { readonly z: number } => true; return q(s) ? s["z"] : 0 }
export function numberLength(x: number): number { const q = (x: number): x is number & Sized => true; return q(x) ? x.length : 0 }
export function numberLengthChain(x: number | undefined): number { const q = (x: number | undefined): x is (number & Sized) | undefined => true; return q(x) ? x?.length ?? 0 : 0 }
export function bigintLength(x: bigint): number { const q = (x: bigint): x is bigint & Sized => true; return q(x) ? x.length : 0 }
export function booleanLength(x: boolean): number { const q = (x: boolean): x is boolean & Sized => true; return q(x) ? x.length : 0 }
export function setMember(x: ReadonlySet<string>): string { const q = (x: ReadonlySet<string>): x is ReadonlySet<string> & { readonly 0: string } => true; return q(x) ? x[0] : "" }
export function setMemberChain(x: ReadonlySet<string> | undefined): string { const q = (x: ReadonlySet<string> | undefined): x is (ReadonlySet<string> & { readonly 0: string }) | undefined => true; return q(x) ? x?.[0] ?? "" : "" }
