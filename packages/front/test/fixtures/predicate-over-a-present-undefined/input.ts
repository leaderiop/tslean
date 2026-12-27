/** T-P6-401: what a predicate says of a key that may be absent, and nothing checks. Of the first group it says that the key `n` is absent
 * or has a value, where the type of the value admits a present `undefined`; of the last one its type leaves the key out. A spread reads
 * the difference. */
type E = { readonly n?: number; readonly k: number }
type O = { readonly n?: number | undefined; readonly k: number }
type U = { readonly n?: unknown; readonly k: number }
interface Full { readonly n: number; readonly k: number }
interface FullT { readonly t: "a" | "b"; readonly n: number; readonly k: number }
type TA = { readonly t: "a"; readonly n?: number | undefined; readonly k: number }
type TB = { readonly t: "b"; readonly n?: number; readonly k: number }
type ClaimedTA = { readonly t: "a"; readonly n?: number; readonly k: number }
interface Holder { readonly o: O }
interface HolderE { readonly o: E }
function isE(x: O): x is E { return x.k === 1 }
function isEofU(x: U): x is E { return x.k === 1 }
function isClaimedTA(x: TA | TB): x is ClaimedTA { return x.t === "a" }
function isHolderE(h: Holder): h is HolderE { return h.o.k === 1 }
function isEOrText(x: string | O): x is E { return typeof x !== "string" && x.k === 1 }
function isTextOrE(x: string | O): x is string | E { return typeof x === "string" || x.k === 1 }
function assertE(x: O): asserts x is E { if (x.k !== 1) throw new Error("no") }

//@ exact x
export function boundary(a: Full, x: O): Full { return isE(x) ? { ...a, ...x } : a }
//@ exact x
export function maybe(a: Full, x: O | undefined): Full { return x !== undefined && isE(x) ? { ...a, ...x } : a }
export function local(a: Full): Full { const x: O = { n: undefined, k: 1 }; return isE(x) ? { ...a, ...x } : a }
export function asserted(a: Full): Full { const x: O = { n: undefined, k: 1 }; assertE(x); return { ...a, ...x } }
export function chosen(a: Full, b: boolean): Full { const x: O = { n: undefined, k: 1 }; return isE(x) ? { ...a, ...(b ? x : { k: 3 }) } : a }
export function whens(a: Full, b: boolean): Full { const x: O = { n: undefined, k: 1 }; return { ...a, ...(b && isE(x) ? x : {}) } }
export function captured(a: Full): Full { const x: O = { n: undefined, k: 1 }; const g = (): Full => (isE(x) ? { ...a, ...x } : a); return g() }
export function unknownKey(a: Full): Full { const x: U = { n: undefined, k: 1 }; return isEofU(x) ? { ...a, ...x } : a }
export function tagged(a: FullT, b: boolean): FullT { const x: TA | TB = b ? { t: "a", n: undefined, k: 1 } : { t: "b", k: 1 }; return isClaimedTA(x) ? { ...a, ...x } : a }
export function kinds(a: Full, b: boolean): Full { const x: string | O = b ? "" : { n: undefined, k: 1 }; return isEOrText(x) ? { ...a, ...x } : a }
//@ exact x
export function keysOfKinds(x: string | O): readonly string[] { return isTextOrE(x) ? Object.keys(x) : [] }

export function renamed(a: Full): Full { const x: O = { n: undefined, k: 1 }; if (!isE(x)) return a; const e = x; return { ...a, ...e } }
export function made(): E { const x: O = { n: undefined, k: 1 }; return isE(x) ? x : { k: 0 } }
export function result(a: Full): Full { return { ...a, ...made() } }
export function nested(a: Full): Full { const h: Holder = { o: { n: undefined, k: 1 } }; return isHolderE(h) ? { ...a, ...h.o } : a }
export function filtered(a: Full, xs: readonly O[]): readonly Full[] { return xs.filter(isE).map((e) => ({ ...a, ...e })) }
export function found(a: Full, xs: readonly O[]): Full { const e = xs.find(isE); return e === undefined ? a : { ...a, ...e } }

export function text(): string { const x: O = { n: undefined, k: 1 }; return isE(x) ? JSON.stringify(x) : "" }
//@ exact x
export function textOfGiven(x: O): string { return isE(x) ? JSON.stringify(x) : "" }
//@ exact x
export function keysOfUnion(x: TA | TB): readonly string[] { return isBOrClaimed(x) ? Object.keys(x) : [] }
//@ exact x
export function keysOfSecond(x: TB | TC): readonly string[] { return isBOrClaimedC(x) ? Object.keys(x) : [] }
type TC = { readonly t: "c"; readonly n?: number | undefined; readonly k: number }
type ClaimedTC = { readonly t: "c"; readonly n?: number; readonly k: number }
function isBOrClaimedC(x: TB | TC): x is TB | ClaimedTC { return x.k === 1 }
export function secondArm(a: Full, b: boolean): Full { const x: O = { n: undefined, k: 1 }; return isE(x) ? { ...a, ...(b ? { k: 3 } : x) } : a }
export function keysOfChoice(b: boolean): readonly string[] { const x: O = { n: undefined, k: 1 }; return isE(x) ? Object.keys(b ? { k: 3 } : x) : [] }

type K1 = { readonly k: 1 }
interface Holder1 { readonly o: K1 }
interface OtherHolder { readonly o: { readonly n?: number; readonly k: number | string } }
type ClaimedK = { readonly t: "a"; readonly k: 1 }
function isBOrClaimed(x: TA | TB): x is TB | ClaimedTA { return x.k === 1 }
function isK1(x: E): x is K1 { return x.k === 1 }
function isG<T extends E>(x: E): x is T { return x.k === 1 }
function assertK1(x: E): asserts x is K1 { if (x.k !== 1) throw new Error("no") }
function isHolder1(h: HolderE): h is Holder1 { return h.o.k === 1 }
function isClaimedK(x: TA | TB): x is ClaimedK { return x.t === "a" }
export function outSpread(a: Full): Full { const x: E = { n: 5, k: 1 }; return isK1(x) ? { ...a, ...x } : a }
export function outName(a: Full): Full { const x: E = { n: 5, k: 1 }; if (!isK1(x)) return a; const y = x; const z: K1 = y; return { ...a, ...z } }
export function outGeneric(a: Full): Full { const x: E = { n: 5, k: 1 }; return isG<K1>(x) ? { ...a, ...x } : a }
export function outClosure(a: Full): Full { const x: E = { n: 5, k: 1 }; const g = (): Full => (isK1(x) ? { ...a, ...x } : a); return g() }
export function outChoice(a: Full): Full { const x: E = { n: 5, k: 1 }; return { ...a, ...(isK1(x) ? x : {}) } }
export function outTwice(a: Full): Full { const x: E = { n: 5, k: 1 }; return isK1(x) ? { ...a, ...{ ...x } } : a }
export function outAsserted(a: Full): Full { const x: E = { n: 5, k: 1 }; assertK1(x); return { ...a, ...x } }
export function outTagged(a: FullT, b: boolean): FullT { const x: TA | TB = b ? { t: "a", n: 5, k: 1 } : { t: "b", k: 1 }; return isClaimedK(x) ? { ...a, ...x } : a }
//@ exact x
export function outBoundary(a: Full, x: E): Full { return isK1(x) ? { ...a, ...x } : a }
export function outKeys(): readonly string[] { const x: E = { n: 5, k: 1 }; return isK1(x) ? Object.keys(x) : [] }
export function outValues(): readonly number[] { const x: E = { n: 5, k: 1 }; return isK1(x) ? Object.values(x) : [] }
export function outText(): string { const x: E = { n: 5, k: 1 }; return isK1(x) ? JSON.stringify(x) : "" }
export function outTextInside(): string { const h: HolderE = { o: { n: 5, k: 1 } }; return isHolder1(h) ? JSON.stringify(h) : "" }
export function outTextOfList(): string { const x: { readonly l: readonly E[] } = { l: [{ n: 5, k: 1 }] }; return isListOf1(x) ? JSON.stringify(x) : "" }
function isListOf1(x: { readonly l: readonly E[] }): x is { readonly l: readonly K1[] } { return x.l.length === 1 }
export function outTextOfTuple(): string { const x: { readonly l: readonly E[] } = { l: [{ n: 5, k: 1 }] }; return isOne1(x) ? JSON.stringify(x) : "" }
function isOne1(x: { readonly l: readonly E[] }): x is { readonly l: readonly [K1] } { return x.l.length === 1 }

// The record inside is converted from the type it is read at, so it lands without the key.
function readsInside(h: OtherHolder): number { return h.o.n ?? 0 }
export function landsInside(): number { const h: HolderE = { o: { n: 5, k: 1 } }; return isHolder1(h) ? readsInside(h) : 0 }
export function landsInsideByName(): number { const h: HolderE = { o: { n: 5, k: 1 } }; if (!isHolder1(h)) return 0; const g = h; const f = (o: HolderE): number => o.o.n ?? 0; return f(g) }

// A name holds the record of another one only where that is all it is ever given, at the type it is read at.
type Wide = { readonly n?: number; readonly k: number | string; readonly z?: number }
function readWide(x: Wide): number { return x.n ?? 0 }
export function landsUnknown(p: E): number { const x: E = p; if (!isK1(x)) return 0; const y = x; return readWide(y) }
export function landsAssigned(b: boolean): number { const x: E = { n: 5, k: 1 }; if (!isK1(x)) return 0; let y = x; const w: K1 = { k: 1 }; if (b) y = w; return readWide(y) }
export function landsRetyped(): number { const x: E = { n: 5, k: 1 }; if (!isK1(x)) return 0; const y: { readonly k: number } = x; return readWide(y) }
// The names of a choice are stored as different records, or one of them is no exact name; a record inside a choice is converted.
type EM = { readonly m?: number; readonly k: number }
const isM1 = (x: EM): x is K1 => x.k === 1
export function landsMixed(b: boolean): number { const x: E = { n: 5, k: 1 }; const w: EM = { m: 7, k: 1 }; if (!isK1(x) || !isM1(w)) return 0; let y = x; if (b) y = w; return readWide(y) }
export function landsHalf(b: boolean, p: E): number { const x: E = { n: 5, k: 1 }; if (!isK1(x) || !isK1(p)) return 0; const y = b ? x : p; return readWide(y) }
export function landsMixedInPlace(b: boolean): number { const x: E = { n: 5, k: 1 }; const w: EM = { m: 7, k: 1 }; return isK1(x) && isM1(w) ? readWide(b ? x : w) : 0 }
export function landsHalfInPlace(b: boolean, p: E): number { const x: E = { n: 5, k: 1 }; return isK1(x) && isK1(p) ? readWide(b ? x : p) : 0 }
export function landsUnknownName(b: boolean, p: E): number { const x: E = { n: 5, k: 1 }; const w: E = p; if (!isK1(x) || !isK1(w)) return 0; const y = b ? x : w; return readWide(y) }
export function landsInsideChosen(b: boolean): number { const h: HolderE = { o: { n: 5, k: 1 } }; const f = (o: HolderE): number => o.o.n ?? 0; return isHolder1(h) ? f(b ? h : h) : 0 }
