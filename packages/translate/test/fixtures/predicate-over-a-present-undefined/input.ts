/** T-P6-401: a type predicate that says that the key `n` is never a present `undefined`, where nothing reads the difference. */
export type E = { readonly n?: number; readonly k: number }
export type O = { readonly n?: number | undefined; readonly k: number }
export interface Full { readonly n: number; readonly k: number }
interface FullT { readonly t: "a" | "b"; readonly n: number; readonly k: number }
type TA = { readonly t: "a"; readonly n?: number | undefined; readonly k: number }
type TB = { readonly t: "b"; readonly n?: number; readonly k: number }
/** `TB` and `Two` where `k` is 1: records of their own. */
interface OneTB { readonly t: "b"; readonly n?: number; readonly k: 1 }
type Two = { readonly n?: number | undefined; readonly p?: number; readonly k: number }
interface OneTwo { readonly n?: number | undefined; readonly p?: number; readonly k: 1 }
type Any = { readonly n?: unknown; readonly p?: number; readonly k: number }
interface Marked { readonly m: number; readonly n?: number | undefined; readonly p?: number; readonly k: number }
interface MarkedAny { readonly m: number; readonly n?: unknown; readonly p?: number; readonly k: number }
function isE(x: O): x is E { return x.k === 1 }
function isFull(x: O): x is Full { return x.k === 1 }
function isM(x: O): x is O & { readonly m?: number } { return x.k === 1 }
function isOneTB(x: TA | TB): x is OneTB { return x.t === "b" && x.k === 1 }
function isOneTwo(x: Two): x is OneTwo { return x.k === 1 }

export function fieldRead(x: O): number { return isE(x) ? (x.n ?? 7) : 0 }
export function backToO(x: O): O { return isE(x) ? x : { k: 0 } }
/** The claim that the key is there with a number is checked. */
export function claimedThere(a: Full, n: number | undefined): Full { const x: O = { n, k: 1 }; return isFull(x) ? { ...a, ...x } : a }
/** The type is the value's own, with no claim. */
export function own(a: Full, b: boolean): Full { const x: E = b ? { k: 1 } : { n: 4, k: 1 }; return x.k === 1 ? { ...a, ...x } : a }
/** A test of the tag claims nothing: the variant `b` says itself that its key is absent or has a value. */
export function byTag(a: FullT, i: number): FullT { const x: TA | TB = i === 0 ? { t: "a", n: undefined, k: 1 } : i === 1 ? { t: "b", k: 1 } : { t: "b", n: 4, k: 1 }; return x.t === "b" ? { ...a, ...x } : a }
/** The predicate says nothing of the keys the type of the value has. */
export function addedKey(a: Full): Full { const x = { n: 2, k: 1 }; return isM(x) ? { ...a, ...x } : a }
//@ exact x
export function boundary(a: Full, x: E): Full { return x.k === 1 ? { ...a, ...x } : a }
/** The variant that the claim is about says itself that its key is absent or has a value; the other one is not asked. */
export function claimedVariant(a: FullT, i: number): FullT { const x: TA | TB = i === 0 ? { t: "a", n: undefined, k: 1 } : i === 1 ? { t: "b", k: 1 } : { t: "b", n: 4, k: 1 }; return isOneTB(x) ? { ...a, ...x } : a }
/** The claimed type admits a present `undefined` too. */
export function sameMarker(n: number | undefined): Marked { const x: Two = { n, k: 1 }; return isOneTwo(x) ? { m: 1, ...x } : { m: 0, k: 0 } }
export function ownUnknown(): MarkedAny { const x: Any = { n: undefined, k: 1 }; return { m: 1, ...x } }

/** The type that a predicate gives the name leaves out `n`; the value goes to a place that declares it, and has it there. */
type K1 = { readonly k: 1 }
type Wide = { readonly n?: number; readonly k: number | string; readonly z?: number }
interface Holder { readonly o: E }
interface Holder1 { readonly o: K1 }
function isK1(x: E): x is K1 { return x.k === 1 }
function isHolder1(h: Holder): h is Holder1 { return h.o.k === 1 }
function readN(x: E): number { return x.n ?? 7 }
function readWide(x: Wide): number { return (x.n ?? 7) + (x.z ?? 0) }
function readInside(h: Holder): number { return h.o.n ?? 7 }
export function landsBack(n: number): number { const x: E = { n, k: 1 }; return isK1(x) ? readN(x) : 0 }
export function landsWider(n: number): number { const x: E = { n, k: 1 }; return isK1(x) ? readWide(x) : 0 }
export function landsByName(n: number): number { const x: E = { n, k: 1 }; if (!isK1(x)) return 0; const y = x; const z: K1 = y; return readWide(z) }
export function landsChosen(n: number): number { const x: E = { n, k: 1 }; const w: E = { n: 9, k: 1 }; return isK1(x) && isK1(w) ? readWide(n > 0 ? x : w) : 0 }
export function landsChosenByName(n: number): number { const x: E = { n, k: 1 }; const w: E = { n: 9, k: 1 }; if (!isK1(x) || !isK1(w)) return 0; let y = n > 0 ? w : x; if (n > 3) y = x; return readWide(y) }
export function landsClaimed(n: number): number { const x: O = { n, k: 1 }; return isE(x) ? readWide(x) : 0 }
export function landsWhole(n: number): number { const h: Holder = { o: { n, k: 1 } }; return isHolder1(h) ? readInside(h) : 0 }
export function answersBack(n: number): O { const x: E = { n, k: 1 }; return isK1(x) ? x : { k: 0 } }
/** The claim is about a record inside the value, whose own keys the spread copies. */
export function spreadHolder(n: number): number { const h: Holder = { o: { n, k: 1 } }; if (!isHolder1(h)) return 0; const w = { p: 4, ...h }; return w.p + w.o.k }
