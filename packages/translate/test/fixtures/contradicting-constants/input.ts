// T-P6-572: a cast or a predicate takes a union to one with a member of the same tag and another constant. A function that ends in D is given a
// value that the type claimed does not have, one that ends in E a value that it has.
// unions of one Lean type: the same tags, the same fields, another constant
type A1 = { readonly p: "1"; readonly q: "1" }
type A2 = { readonly p: "2"; readonly q: "2" }
type B2 = { readonly p: "2"; readonly q: "3" }
type SA = A1 | A2
type SB = A1 | B2
export function sameCast(c: SA): string { const x = c as SB; return x.q }
export function sameCastD(): string { return sameCast({ p: "2", q: "2" }) }
export function sameList(c: SA): string { const xs = [c] as readonly SB[]; const x = xs[0]; return x === undefined ? "none" : x.q }
export function sameListD(): string { return sameList({ p: "2", q: "2" }) }
export function sameField(c: SA): string { const b = { u: c } as { readonly u: SB }; return b.u.q }
export function sameFieldD(): string { return sameField({ p: "2", q: "2" }) }
export function sameOpt(c: SA | undefined): string { const x = c as SB | undefined; return x === undefined ? "none" : x.q }
export function sameOptD(): string { return sameOpt({ p: "2", q: "2" }) }
export function sameFn(c: SA): string { const f = ((s: SB) => s.q) as (s: SA) => string; return f(c) }
export function sameFnD(): string { return sameFn({ p: "2", q: "2" }) }
export function sameMap(c: SA): string { const m = new Map([["k", c]]) as ReadonlyMap<string, SB>; const x = m.get("k"); return x === undefined ? "none" : x.q }
export function sameMapD(): string { return sameMap({ p: "2", q: "2" }) }
export function sameTuple(c: SA): string { const m = [c, 1] as readonly [SB, number]; return m[0].q }
export function sameTupleD(): string { return sameTuple({ p: "2", q: "2" }) }
export function toOther(c: SA): string { const x = (c as SB) as B2; return x.q }
export function toOtherD(): string { return toOther({ p: "2", q: "2" }) }
// a wider property
type W1 = { readonly p: "1"; readonly q: string }
type W2 = { readonly p: "2"; readonly q: "2" }
type N1 = { readonly p: "1"; readonly q: "7" }
type SW = W1 | W2
type SN = N1 | W2
export function wideCast(c: SW): string { const x = c as SN; return x.q }
export function wideCastD(): string { return wideCast({ p: "1", q: "z" }) }
export function wideCastE(): string { return wideCast({ p: "1", q: "7" }) }
export function wideMember(c: SW): string { const x = c as N1; return x.q }
export function wideMemberD(): string { return wideMember({ p: "1", q: "z" }) }
export function wideRecord(c: W1): string { const x = c as N1; return x.q }
export function wideRecordD(): string { return wideRecord({ p: "1", q: "z" }) }
export function wideRecordUnion(c: W1): string { const x = c as SN; return x.q }
export function wideRecordUnionD(): string { return wideRecordUnion({ p: "1", q: "z" }) }
function isN(c: SW): c is SN { return c.q.length === 1 }
export function widePred(c: SW): string { return isN(c) ? c.q : "no" }
export function widePredD(): string { return widePred({ p: "1", q: "z" }) }
function isN1(c: SW): c is N1 { return c.q.length === 1 }
export function widePred1(c: SW): string { return isN1(c) ? c.q : "no" }
export function widePred1D(): string { return widePred1({ p: "1", q: "z" }) }
type E1 = { readonly p: "1"; readonly q: "7" | "8" }
type SE = E1 | W2
export function eitherCast(c: SE): string { const x = c as SN; return x.q }
export function eitherCastD(): string { return eitherCast({ p: "1", q: "8" }) }
type O1 = { readonly p: "1"; readonly q?: "7" }
type SO = O1 | W2
export function optCast(c: SO): string { const x = c as SN; return x.q }
export function optCastD(): string { return optCast({ p: "1" }) }
export function optMember(c: SO): string { const x = c as N1; return x.q }
export function optMemberD(): string { return optMember({ p: "1" }) }
type M1 = { readonly p: "1" }
type SM = M1 | W2
export function lessCast(c: SM): string { const x = c as SN; return x.q }
export function lessCastD(): string { return String(lessCast({ p: "1" })) }
// false claims of the tag itself: text, boolean
type T1 = { readonly ok: true; readonly q: "1" }
type T2 = { readonly ok: false; readonly q: "2" }
type T3 = { readonly ok: false; readonly q: "3" }
export function boolCast(c: T1 | T2 | T3): string { const x = c as T1 | T2; return x.q }
export function boolCastD(): string { return boolCast({ ok: false, q: "3" }) }
type R1 = { readonly p: "1"; readonly ok: true }
type R2 = { readonly p: "2"; readonly ok: true }
type R3 = { readonly p: "2"; readonly ok: false }
export function boolSaid(c: R1 | R3): string { const x = c as R1 | R2; return x.ok ? "yes" : "no" }
export function boolSaidD(): string { return boolSaid({ p: "2", ok: false }) }
// nested unions
type I1 = { readonly p: "1"; readonly u: SA }
type I2 = { readonly p: "2"; readonly u: SA }
type J1 = { readonly p: "1"; readonly u: SB }
export function nested(c: I1 | I2): string { const x = c as J1 | I2; return x.p === "1" ? x.u.q : "two" }
export function nestedD(): string { return nested({ p: "1", u: { p: "2", q: "2" } }) }
export function nestedMember(c: I1 | I2): string { const x = c as J1; return x.u.q }
export function nestedMemberD(): string { return nestedMember({ p: "1", u: { p: "2", q: "2" } }) }
function isJ(c: I1 | I2): c is J1 & I1 { return c.p === "1" }
export function nestedPred(c: I1 | I2): string { return isJ(c) ? c.u.q : "no" }
export function nestedPredD(): string { return nestedPred({ p: "1", u: { p: "2", q: "2" } }) }
function isSB(xs: readonly SA[]): xs is readonly A1[] { return xs.length === 1 }
export function listPred(c: SA): string { const xs: readonly SA[] = [c]; if (!isSB(xs)) return "no"; const x = xs[0]; return x === undefined ? "none" : x.q }
export function listPredD(): string { return listPred({ p: "2", q: "2" }) }
type AskA = { f(v: SA): string }
type AskB = { f(v: SB): string }
type AskBoth = { f(v: SA | B2): string }
export function method(c: SA): string { const h: AskB = { f: (v) => v.q }; const g = h as AskA; return g.f(c) }
export function methodD(): string { return method({ p: "2", q: "2" }) }
type One = { readonly kind: "2"; readonly code: "1" }
type Two = { readonly kind: "1"; readonly code: "2" }
type Three = { readonly kind: "1"; readonly code: "3" }
type Codes = One | Two | Three
type AskCodes = { f(v: Codes): string }
type AskTwo = { f(v: One | Two): string }
export function wider(c: Codes): string { const h: AskTwo = { f: (v) => v.code }; const g: AskCodes = h; return g.f(c) }
export function widerD(): string { return wider({ kind: "1", code: "3" }) }
function ask(h: AskCodes, c: Codes): string { return h.f(c) }
export function given(c: Codes): string { const h: AskTwo = { f: (v) => v.code }; return ask(h, c) }
export function givenD(): string { return given({ kind: "1", code: "3" }) }
export function set(c: SA): string { const s = new Set([c]) as ReadonlySet<SB>; let r = ""; for (const x of s) r = r + x.q; return r }
export function setD(): string { return set({ p: "2", q: "2" }) }
export function loop(c: SA): string { let r = ""; for (const x of [c] as readonly SB[]) r = r + x.q; return r }
export function loopD(): string { return loop({ p: "2", q: "2" }) }
function must(c: Codes): asserts c is One | Two { if (c.kind.length !== 1) throw new Error("no") }
function readTwo(c: One | Two): string { return c.code }
export function asserted(c: Codes): string { must(c); return readTwo(c) }
export function assertedD(): string { return asserted({ kind: "1", code: "3" }) }
export function dflt(c: SA | undefined): string { const x = (c ?? { p: "1", q: "1" }) as SB; return x.q }
export function dfltD(): string { return dflt({ p: "2", q: "2" }) }
export function arms(b: boolean, c: SA, d: SB): string { const x = (b ? c : d) as SB; return x.q }
export function armsD(): string { return arms(true, { p: "2", q: "2" }, { p: "1", q: "1" }) }
export function param(c: SA): string { return (({ q }: SB) => q)(c as SB) }
export function paramD(): string { return param({ p: "2", q: "2" }) }
export function result(c: SA): SB { return c as SB }
export function resultD(): string { return result({ p: "2", q: "2" }).q }
export function assign(c: SA): string { let x: SB = { p: "1", q: "1" }; x = c as SB; return x.q }
export function assignD(): string { return assign({ p: "2", q: "2" }) }
export function push(c: SA): string { const xs: SB[] = []; xs.push(c as SB); return xs.length === 1 ? xs[0]!.q : "none" }
export function pushD(): string { return push({ p: "2", q: "2" }) }
export function equal(c: SA, d: SB): boolean { return (c as SB).q === d.q }
export function equalD(): string { return String(equal({ p: "2", q: "2" }, { p: "2", q: "3" })) }
export function spreadIn(c: SA): string { const o = { u: { p: "1", q: "1" } as SB, n: 1 }; const r = { ...o, u: c as SB }; return r.u.q }
export function spreadInD(): string { return spreadIn({ p: "2", q: "2" }) }
export function onlyTag(c: SA): string { return (c as SB).p }
export function onlyTagE(): string { return onlyTag({ p: "2", q: "2" }) }
export function right(c: SA): string { const x = c as SB; return x.q }
export function rightE(): string { return right({ p: "1", q: "1" }) }
const K: SB = { p: "2", q: "2" } as SA as SB
export function constD(): string { return K.q }
const KD = right({ p: "2", q: "2" })
export function const2D(): string { return KD }
const KE = right({ p: "1", q: "1" })
export function const3E(): string { return KE }
type G<X> = { readonly v: X }
function hold<X>(x: X): G<X> { return { v: x } }
export function gen(c: SA): string { const g = hold(c) as G<SB>; return g.v.q }
export function genD(): string { return gen({ p: "2", q: "2" }) }
export function either(c: SA | boolean): string { const x = c as SB | boolean; return typeof x === "boolean" ? "b" : x.q }
export function eitherD(): string { return either({ p: "2", q: "2" }) }
export function mem(c: boolean | A2): string { const x = c as boolean | B2; return typeof x === "boolean" ? "b" : x.q }
export function memD(): string { return mem({ p: "2", q: "2" }) }
type Rec = { readonly k: "1"; readonly q: "1"; readonly next: Rec | undefined } | { readonly k: "2"; readonly q: "2"; readonly next: Rec | undefined }
type Rec2 = { readonly k: "1"; readonly q: "1"; readonly next: Rec2 | undefined } | { readonly k: "2"; readonly q: "3"; readonly next: Rec2 | undefined }
export function recur(c: Rec): string { const x = c as Rec2; return x.q }
export function recurD(): string { return recur({ k: "2", q: "2", next: undefined }) }
