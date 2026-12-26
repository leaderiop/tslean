/** T-P6-243: a text or a boolean claimed to be the tag of a record. The Lean record of a variant leaves its tag out, and a union is made
 * from the tag a type says, so a reader answers with the literal: the value is compared with it where the record is made. The test runs
 * each exported function in Node and in Lean, with the tag and with another value; `kept…` answers with the value held, whatever is claimed. The constants at the end: `lied…` gives a
 * record another tag, `true…` its own, and nothing answers with the literal of `still…`. */

type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }
type Res = Ok | { readonly ok: false; readonly v: number }
/** No variant of `U`: it holds its tag as a field, and is one where it lands at `U`. */
interface W { readonly _tag: "A"; readonly v: number; readonly w: number }
/** No union is told apart by this field. */
interface Plain { readonly name: "A"; readonly v: number }
interface Holder { readonly k: "A"; readonly n: number }
interface Opt { readonly _tag?: "A" }
interface S { readonly _tag: string; readonly v: number }
interface SKinds { readonly _tag: string | number; readonly v: number }
interface OkKinds { readonly ok: string | boolean; readonly v: number }
interface SOpt { readonly _tag?: string; readonly v: number }
interface SKindsOpt { readonly _tag?: string | number; readonly v: number }
type Text = "A"
type Named = { readonly kind: Text; readonly n: number }
type NamedU = Named | { readonly kind: "B"; readonly n: number }
enum E { A = "A", B = "B" }
type EA = { readonly _tag: E.A; readonly v: number }
type EU = EA | { readonly _tag: E.B; readonly v: number }
type MA = { _tag: "A"; v: number }
type MU = MA | { _tag: "B"; v: number }
interface MW { _tag: "A"; v: number; w: number }
interface MBox { w: MW; n: number }

const KEY = "A" as const
const isTagA = (t: string): t is "A" => t.length === 1
function assertTagA(t: string): asserts t is "A" {}
function assertTrue(b: boolean): asserts b {}
const isTrue = (b: boolean): b is true => b || !b
const isA = (s: S): s is A => s.v > 0
const hasTagA = (s: { readonly v: number }): s is A => s.v > 0
const isKindsA = (s: SKinds): s is SKinds & A => s.v > 0
const isKindsOk = (s: OkKinds): s is OkKinds & Ok => s.v > 0
const isOptA = (s: SOpt): s is SOpt & A => s.v > 0
const isKindsOptA = (s: SKindsOpt): s is SKindsOpt & A => s.v > 0
const tagOf = (a: A): string => a._tag
const tagOfU = (u: U): string => u._tag
const tagOfW = (w: W): string => w._tag
const tagOfMU = (u: MU): string => u._tag
const okOf = (r: Res): boolean => r.ok
const asU = (w: W): U => w
const same = (a: A): A => a
const taken = (t: "A"): string => tagOf({ _tag: t, v: 1 })
const claimedCall = (t: string): "A" => t as "A"
/** The parameter of a method is bivariant: a function of `"A"` is one of `string`, with no cast and no predicate. */
interface OfText { of(t: string): string }
interface ToUnion { of(t: string): U }
interface OfFlag { of(b: boolean): boolean }
interface Cell<K extends string> { readonly kind: K; readonly n: number }
const cellOf = <K extends string>(kind: K): Cell<K> => ({ kind, n: 1 })

export class Data {
  readonly _tag: "A"
  readonly v: number
  constructor(t: "A") {
    this._tag = t
    this.v = 1
  }
}
export class Fixed {
  readonly _tag = "A"
  readonly v: number
  constructor(v: number) {
    this.v = v
  }
}

// The object literal.
export function inPlace(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
export function claimed(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, v: 1 }; return tagOf(a) } return "no" }
export function named(t: string): string { const k = t as "A"; const a: A = { _tag: k, v: 1 }; return tagOf(a) }
export function param(t: string): string { return taken(t as "A") }
export function shorthand(t: string): string { const _tag = t as "A"; const a: A = { _tag, v: 1 }; return a._tag }
export function toUnion(t: string): string { const u: U = { _tag: t as "A", v: 1 }; return tagOfU(u) }
export function passed(t: string): string { return same({ _tag: t as "A", v: 1 })._tag }
export function returned(t: string): string { const make = (): A => ({ _tag: t as "A", v: 1 }); return make()._tag }
export function listed(t: string): string { const xs: readonly A[] = [{ _tag: t as "A", v: 1 }]; let r = ""; for (const x of xs) r = r + x._tag; return r }
export function looped(t: string): string { let r = ""; for (const k of [t, "A"]) { const a: A = { _tag: k as "A", v: 1 }; r = r + a._tag + "." } return r }
export function satisfied(t: string): string { const a = { _tag: t as "A", v: 1 } satisfies A; return a._tag }
export function twice(t: string): string { const a: A = { _tag: t as "A", v: 1 }; const b: A = { ...a, v: 2 }; return tagOf(b) }
export function wideAsUnion(t: string): string { const w: W = { _tag: t as "A", v: 1, w: 1 }; return tagOfU(asU(w)) }
export function alias(t: string): string { const x: Named = { kind: t as Text, n: 1 }; const u: NamedU = x; return u.kind }
export function enumMember(t: string): string { const a: EA = { _tag: t as E.A, v: 1 }; return a._tag }
export function enumUnion(t: string): string { const a: EU = { _tag: t as E.A, v: 1 }; return a._tag }
export function constructed(t: string): string { return tagOfU(new Data(t as "A")) }

// The value of a literal type: where it comes from says nothing.
export function fromField(t: string): string { const h: Holder = { k: t as "A", n: 1 }; return tagOf({ _tag: h.k, v: h.n }) }
export function fromList(t: string): string { const ks: readonly "A"[] = [t as "A"]; const k = ks[0]; return k === undefined ? "none" : tagOf({ _tag: k, v: 1 }) }
export function fromTuple(t: string): string { const p: readonly ["A", number] = [t as "A", 1]; return tagOf({ _tag: p[0], v: p[1] }) }
export function fromMethod(t: string): string { return tagOf({ _tag: t.trim() as "A", v: 1 }) }
export function fromKinds(t: string): string { const k: string | number = t === "" ? 1 : t; return tagOf({ _tag: k as "A", v: 1 }) }
export function fromOption(t: string): string { const k: string | undefined = t === "" ? undefined : t; return tagOf({ _tag: k as "A", v: 1 }) }
export function fromLiterals(t: string): string { const k = t as "A" | "Q"; return tagOf({ _tag: k as "A", v: 1 }) }
export function conditional(t: string): string { const a: A = { _tag: t.length === 1 ? (t as "A") : "A", v: 1 }; return a._tag }
export function coalesced(t: string): string { const o: Opt = { _tag: t as "A" }; const a: A = { _tag: o._tag ?? "A", v: 1 }; return a._tag }
export function reassigned(t: string): string { let k: "A" = "A"; if (t !== "") k = t as "A"; return tagOf({ _tag: k, v: 1 }) }

export function fromMap(t: string): string { const m = new Map<string, "A">([["k", t as "A"]]); const k = m.get("k"); return k === undefined ? "none" : tagOf({ _tag: k, v: 1 }) }
export function fromSet(t: string): string { let r = ""; for (const k of new Set<"A">([t as "A"])) r = r + tagOf({ _tag: k, v: 1 }); return r }
export function fromDefault(t: string): string { const f = (k: "A" = t as "A"): string => tagOf({ _tag: k, v: 1 }); return f() }
export function fromDestructured(t: string): string { const { k } = { k: t as "A" }; return tagOf({ _tag: k, v: 1 }) }
export function mapped(t: string): string { let r = ""; for (const u of [t as "A"].map((_tag): U => ({ _tag, v: 1 }))) r = r + u._tag; return r }
export function generic(t: string): string { const x: Cell<"A"> | Cell<"B"> = cellOf(t as "A"); return x.kind }

// No cast and no predicate where the record is made: an assertion, or a parameter of a method.
export function asserted(t: string): string { assertTagA(t); const a: A = { _tag: t, v: 1 }; return tagOf(a) }
export function assertedSatisfied(t: string): string { assertTagA(t); return ({ _tag: t, v: 1 } satisfies A)._tag }
export function claimedUnion(t: string): string { if (isTagA(t)) { const u: U = { _tag: t, v: 1 }; return u._tag } return "no" }
export function bivariant(t: string): string { const f: OfText["of"] = taken; return f(t) }
export function bivariantLambda(t: string): string { const f: OfText["of"] = (k: "A") => tagOf({ _tag: k, v: 1 }); return f(t) }
export function bivariantPassed(t: string): string { const run = (f: OfText["of"]): string => f(t); return run(taken) }
export function bivariantUnion(t: string): string { const f: ToUnion["of"] = (k: "A") => ({ _tag: k, v: 1 }); return f(t)._tag }

// The spread.
export function spread(t: string): string { const a: A = { _tag: "A", v: 2 }; const b: A = { ...a, _tag: t as "A" }; return b._tag }
export function spreadBoth(t: string): string { const a: A = { _tag: "A", v: 2 }; const b: A = { ...a, _tag: t as "A", v: 3 }; return tagOf(b) }
/** The value given is the result of a call, which Lean binds first. */
export function spreadCalled(t: string): string { const a: A = { _tag: "A", v: 2 }; const b: A = { ...a, _tag: claimedCall(t) }; return b._tag }
export function merged(t: string): string { const a: A = { _tag: "A", v: 2 }; const p = { v: 3 }; const b: A = { ...a, ...p, _tag: t as "A" }; return b._tag }
export function mergedWhen(t: string): string { const a: A = { _tag: "A", v: 1, ...(t !== "" ? { _tag: t as "A" } : {}) }; return a._tag }
/** The tag is the one of the optional field where it is present, and the one before it elsewhere. */
export function laterOptional(t: string): string { const s: S = { _tag: t, v: 1 }; const o: Opt = t.length === 2 ? { _tag: "A" } : {}; if (isA(s)) { const a: A = { ...s, ...o }; return a._tag } return "no" }
export function laterKinds(t: string): string { const s: SKinds = { _tag: t === "" ? 1 : t, v: 1 }; const o: Opt = t.length === 2 ? { _tag: "A" } : {}; if (isKindsA(s)) { const a: A = { ...s, ...o }; return a._tag } return "no" }
export function heldOptional(t: string): string { const s: SOpt = t.length === 2 ? { v: 1 } : { _tag: t, v: 1 }; const p: Opt = { _tag: "A" }; if (isOptA(s)) { const a: A = { ...p, ...s }; return a._tag } return "no" }
export function optionalKinds(t: string): string { const s: SKindsOpt = t.length === 2 ? { v: 1 } : { _tag: t === "" ? 1 : t, v: 1 }; const p: Opt = { _tag: "A" }; if (isKindsOptA(s)) { const a: A = { ...p, ...s }; return a._tag } return "no" }
/** No source gives a tag to two letters: Node reads `undefined`. */
export function onlyOptional(t: string): string { const s: SOpt = t.length === 2 ? { v: 1 } : { _tag: t, v: 1 }; const p = { v: 1 }; if (isOptA(s)) { const a: A = { ...s, ...p }; return a._tag } return "no" }
/** Only the second source gives the tag: the first is claimed to have one, and has none. */
export function replaced(t: string): string { const s: { readonly v: number } = { v: 1 }; const a: A = { _tag: t as "A", v: 2 }; if (hasTagA(s)) { const b: A = { ...s, ...a }; return b._tag } return "no" }
/** The first source has another tag, and the second replaces it. */
export function overwritten(t: string): string { const s: S = { _tag: t, v: 1 }; const a: A = { _tag: "A", v: 2 }; if (isA(s)) { const b: A = { ...s, ...a }; return b._tag } return "no" }

// The assignment to a tag.
function retagged(t: string): MU { let w: MW = { _tag: "A", v: 1, w: 1 }; w._tag = t as "A"; return w }
export function assigned(t: string): string { return tagOfMU(retagged(t)) }
export function assignedVariant(t: string): string { let a: MA = { _tag: "A", v: 1 }; if (t !== "") { a.v = 2; a._tag = t as "A" } return a._tag }
export function assignedCalled(t: string): string { let a: MA = { _tag: "A", v: 1 }; a._tag = claimedCall(t); return a._tag }
/** A field of the variant that is no tag is assigned as ever. */
export function assignedField(t: string): string { let a: MA = { _tag: "A", v: 0 }; a.v = t.length; a._tag = t as "A"; return a._tag + (a.v === 1 ? "one" : "other") }

// A boolean.
export function bool(b: boolean): boolean { const r: Ok = { ok: b as true, v: 1 }; return r.ok }
export function boolClaimed(b: boolean): boolean { if (isTrue(b)) { const r: Ok = { ok: b, v: 1 }; return okOf(r) } return true }
export function boolNamed(b: boolean): boolean { const k = b as true; return okOf({ ok: k, v: 1 }) }
export function boolSpread(b: boolean): boolean { const r: Ok = { ok: true, v: 1 }; const s: Ok = { ...r, ok: b as true }; return s.ok }
export function boolKinds(b: boolean): boolean { const s: OkKinds = { ok: b, v: 1 }; const p = { v: 2 }; if (isKindsOk(s)) { const r: Ok = { ...s, ...p }; return r.ok } return true }
export function boolAsserted(b: boolean): boolean { assertTrue(b); return okOf({ ok: b, v: 1 }) }
export function boolBivariant(b: boolean): boolean { const f: OfFlag["of"] = (k: true) => okOf({ ok: k, v: 1 }); return f(b) }

// Nothing answers with the literal: the text is kept, and the value is Node's whatever is claimed.
export function keptCast(t: string): string { return t as "A" }
export function keptField(t: string): string { const p: Plain = { name: t as "A", v: 1 }; return p.name }
export function keptEqual(t: string): string { return (t as string as "A") === "A" ? "y" : "n" }
export function keptText(t: string): string { return `${t as "A"}!` + (t as "A") }
export function keptTruth(t: string): string { return (t as "") ? "y" : "n" }
export function keptSwitch(t: string): string { const k = t as "A" | "Q"; switch (k) { case "A": return "a"; case "Q": return "q" } }
export function keptBool(b: boolean): boolean { return (b as true) === true }
/** The tag is written: nothing is compared. */
export function written(t: string): string { const k = "A"; const a: A = { _tag: KEY, v: 1 }; const b: A = { ...a, _tag: k }; const c: A = { ...b, v: 2, _tag: t === "A" ? KEY : t === "Q" ? "A" : KEY }; const p = { v: 3 }; const e: A = { ...c, ...p, _tag: k }; let d: MW = { _tag: KEY, v: 1, w: 1 }; d._tag = "A"; return d._tag + tagOf(c) + tagOf(e) + tagOfU(new Fixed(1)) + tagOfW({ _tag: "A", v: 1, w: 1 }) }

// Module constants.
const falseText: string = "Q"
const trueText: string = "A"
const falseFlag: boolean = false
const trueFlag: boolean = true
const base: A = { _tag: "A", v: 1 }
const sizeOf = (b: MBox): number => b.n
const answer = (r: Res): string => (r.ok ? "yes" : "no")

export const liedLiteral = ({ _tag: falseText as "A", v: 1 } as A)._tag
export const trueLiteral = ({ _tag: trueText as "A", v: 1 } as A)._tag
export const liedPassed = tagOf({ _tag: falseText as "A", v: 1 })
export const truePassed = tagOf({ _tag: trueText as "A", v: 1 })
export const liedSpread = tagOf({ ...base, _tag: falseText as "A" })
export const trueSpread = tagOf({ ...base, _tag: trueText as "A" })
export const liedWide = tagOfU({ _tag: falseText as "A", v: 1, w: 1 } as W)
export const trueWide = tagOfU({ _tag: trueText as "A", v: 1, w: 1 } as W)
export const liedFlag = answer({ ok: falseFlag as true, v: 1 })
export const trueFlagged = answer({ ok: trueFlag as true, v: 1 })
export const liedCalled = inPlace("Q")
export const trueCalled = inPlace("A")
export const liedParam = param("Q")
export const trueParam = param("A")
export const liedConditional = conditional("Q")
export const trueConditional = conditional("A")
export const liedConstructed = constructed("Q")
export const trueConstructed = constructed("A")
export const liedAsserted = asserted("Q")
export const trueAsserted = asserted("A")
export const liedBivariant = bivariant("Q")
export const trueBivariant = bivariant("A")
export const liedCalledSpread = spread("Q")
export const trueCalledSpread = spread("A")
export const liedMerged = merged("Q")
export const trueMerged = merged("A")
export const liedLater = laterOptional("Q")
export const trueLater = laterOptional("QQ")
export const liedAssigned = assigned("Q")
export const trueAssigned = assigned("A")
export const liedAssignedVariant = assignedVariant("Q")
export const trueAssignedVariant = assignedVariant("A")
export const liedCalledFlag = boolNamed(false) ? "yes" : "no"
export const trueCalledFlag = boolNamed(true) ? "yes" : "no"
export const trueOverwritten = overwritten("Q")
export const trueWritten = [1].map((v) => { const k = "A"; return tagOf({ _tag: k, v }) })[0] ?? "none"
export const stillPlain = ({ name: falseText as "A", v: 1 } as Plain).name
export const stillCalled = keptCast("Q")
