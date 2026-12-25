/** T-P6-197, T-P6-203: a module constant whose initialiser calls a function that reads a container a type predicate claims holds
 * something else: `lied…` where the claim is false of what is read, `true…` where it is true or is not checked. */
type Texts = readonly (string | null)[]
interface Slot { readonly v: string | null; readonly n: number }
interface NullSlot { readonly v: null; readonly n: number }
const isNull = (x: string | null): x is null => x !== ""
const allNull = (xs: Texts): xs is readonly null[] => xs.length > 0
const isNullSlot = (b: Slot): b is NullSlot => b.n > 0
const allSlots = (xs: readonly Slot[]): xs is readonly NullSlot[] => xs.length > 0
const isPair = (p: readonly [string | null, number]): p is readonly [null, number] => p[1] > 0
const nullMap = (m: ReadonlyMap<string, Slot>): m is ReadonlyMap<string, NullSlot> => m.get("k") !== undefined
const isFn = (f: () => string | null): f is () => null => f() !== ""
interface Extra { readonly v: string | null; readonly n: number; readonly extra: string }
const isExtra = (b: Slot): b is Extra => b.n > 0

function forEvery(xs: Texts): number { if (xs.every(isNull)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 9 }
function forAll(xs: Texts): number { if (allNull(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
function back(xs: Texts): Texts { if (allNull(xs)) { return xs } return [] }
function optional(xs: Texts | null): number { const p = (y: Texts | null): y is readonly null[] | null => true; if (p(xs)) { if (xs === null) return 5; let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
function optionalBack(xs: Texts | null): Texts | null { const p = (y: Texts | null): y is readonly null[] | null => true; if (p(xs)) return xs; return [] }
function slot(b: Slot): boolean { return isNullSlot(b) ? b.v === null : false }
function slotN(b: Slot): number { return isNullSlot(b) ? b.n : 9 }
function slotWhole(b: Slot): number { if (isNullSlot(b)) { const c = b; return c.n } return 9 }
function slots(xs: readonly Slot[]): number { if (allSlots(xs)) { let n = 0; for (const x of xs) { if (x.v === null) n = n + 1 } return n } return 9 }
function pair(p: readonly [string | null, number]): boolean { return isPair(p) ? p[0] === null : false }
function entries(b: Slot): number { const m: ReadonlyMap<string, Slot> = new Map<string, Slot>([["k", b]]); if (nullMap(m)) { const e = m.get("k"); return e === undefined ? 1 : e.v === null ? 2 : 3 } return 9 }
function called(s: string | null): boolean { const f = (): string | null => s; return isFn(f) ? f() === null : false }
function extra(b: Slot): number { return isExtra(b) ? b.n : 9 }
function extraWhole(b: Slot): number { if (isExtra(b)) { const c = b; return c.n } return 9 }
// The contents are judged where the container is read, whether or not one of them is; a test of the container, and a field that
// lands at the type it is declared at, judge nothing.
function unread(xs: Texts): number { if (allNull(xs)) { let n = 0; for (const _ of xs) { n = n + 1 } return n } return 9 }
function otherMember(p: readonly [string | null, number]): number { return isPair(p) ? p[1] : 9 }
function entryN(b: Slot): number { const m: ReadonlyMap<string, Slot> = new Map<string, Slot>([["k", b]]); if (nullMap(m)) { const e = m.get("k"); return e === undefined ? 1 : e.n } return 9 }
function optionalTest(xs: Texts | null): number { const p = (y: Texts | null): y is readonly null[] | null => true; return p(xs) ? (xs ? 1 : 2) : 9 }
function slotLand(b: Slot): string | null { if (isNullSlot(b)) { return b.v } return "z" }
// An optional field that holds its `undefined`.
interface Noted { readonly v: string | null; readonly note?: string | undefined }
interface NullNoted { readonly v: null; readonly note?: string | undefined }
function noted(b: Noted): number { const p = (q: Noted): q is NullNoted => true; if (p(b)) { const c = b; return c.note === undefined ? 1 : 2 } return 9 }

// T-P6-203: `a ?? b` and `a || b` take the option `a` at the payload of their result. A container that lands there at the type
// its place holds is passed on with nothing judged, wherever the result goes; at the type claimed it is judged.
type Undefs = readonly (string | undefined)[]
type Boths = readonly (string | null | undefined)[]
type Loose = Texts | null | undefined
const nullOr = (xs: Texts | undefined): xs is readonly null[] | undefined => true
const nullOrNil = (xs: Loose): xs is readonly null[] | null | undefined => true
const undefsOr = (xs: Undefs | null): xs is readonly undefined[] | null => true
const nullsOf = (xs: Boths | undefined): xs is readonly null[] | undefined => true
const nilsOf = (xs: Boths | null | undefined): xs is readonly (null | undefined)[] | null | undefined => true
const slotOr = (b: Slot | undefined): b is NullSlot | undefined => true
const pairOr = (p: readonly [string | null, number] | undefined): p is readonly [null, number] | undefined => true
const isUnder = (f: () => Texts | undefined): f is () => readonly null[] | undefined => true
interface Holder { readonly xs: Texts | undefined }
function orElse(xs: Texts | undefined, d: Texts): Texts { return nullOr(xs) ? xs ?? d : d }
function orElseUndefs(xs: Undefs | null, d: Undefs): Undefs { return undefsOr(xs) ? xs ?? d : d }
function orElseNulls(xs: Boths | undefined, d: Boths): Boths { return nullsOf(xs) ? xs ?? d : d }
function orElseNils(xs: Boths | null | undefined, d: Boths): Boths { return nilsOf(xs) ? xs ?? d : d }
function orElseSlot(b: Slot | undefined, d: Slot): Slot { return slotOr(b) ? b ?? d : d }
function orElsePair(p: readonly [string | null, number] | undefined, d: readonly [string | null, number]): readonly [string | null, number] { return pairOr(p) ? p ?? d : d }
function orElseMap(b: Slot, absent: boolean): number { const empty: ReadonlyMap<string, Slot> = new Map<string, Slot>(); const m: ReadonlyMap<string, Slot> | undefined = absent ? undefined : new Map<string, Slot>([["k", b]]); const p = (q: ReadonlyMap<string, Slot> | undefined): q is ReadonlyMap<string, NullSlot> | undefined => true; if (p(m)) { const all: ReadonlyMap<string, Slot> = m ?? empty; const e = all.get("k"); return e === undefined ? 1 : e.v === null ? 2 : 3 } return 9 }
function orElseNil(xs: Loose, d: Texts): Texts { return nullOrNil(xs) ? xs ?? d : d }
function orNil(xs: Loose, d: Texts): Texts { return nullOrNil(xs) ? xs || d : d }
function orElseOption(xs: Loose, o: Texts | undefined): Texts | undefined { return nullOrNil(xs) ? xs ?? o : o }
function orElseEither(xs: Texts | undefined, o: Texts | undefined): Texts | undefined { return nullOr(xs) ? xs ?? o : o }
function orOption(xs: Loose, o: Texts | undefined): Texts | undefined { return nullOrNil(xs) ? xs || o : o }
function orElseHeld(h: Holder, d: Texts): Texts { return nullOr(h.xs) ? h.xs ?? d : d }
function orElseMember(p: readonly [Texts | undefined, number], d: Texts): Texts { return nullOr(p[0]) ? p[0] ?? d : d }
function orElseElement(hs: readonly (Texts | undefined)[], d: Texts): Texts { return nullOr(hs[0]) ? hs[0] ?? d : d }
const given: Texts | undefined = ["q"]
function orElseGiven(d: Texts): Texts { return nullOr(given) ? given ?? d : d }
function orElseChain(xs: Texts | undefined, o: Texts | undefined, d: Texts): Texts { return nullOr(xs) ? xs ?? (o ?? d) : d }
function orElseN(b: Slot | undefined, d: Slot): number { return slotOr(b) ? (b ?? d).n : 9 }
function orElseLoop(xs: Texts | undefined, d: Texts): number { let n = 0; if (nullOr(xs)) { for (const x of xs ?? d) { if (x === null) n = n + 1 } } return n }
function orElseTest(xs: Texts | undefined, d: Texts): number { if (nullOr(xs)) { return (xs ?? d) ? 1 : 2 } return 9 }
// The operand lands at the type claimed, or is read before it lands.
function orElseClaimed(xs: Texts | undefined, d: readonly null[]): readonly null[] { return nullOr(xs) ? xs ?? d : d }
function orNilClaimed(xs: Loose, d: readonly null[]): Texts { return nullOrNil(xs) ? xs || d : d }
function orElseResult(xs: Texts | undefined, d: Texts): Texts { const f = (): Texts | undefined => xs; return isUnder(f) ? f() ?? d : d }
// Every other place a value is passed on to without a read of it: its flow site says where it lands. The record `{ xs }` has the
// type claimed of `xs`.
function onRight(xs: Texts, o: Texts | undefined): Texts { return allNull(xs) ? o ?? xs : [] }
function chosen(xs: Texts, c: boolean, d: Texts): Texts { return allNull(xs) ? (c ? xs : d) : d }
function countTexts(xs: Texts): number { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n }
function countNulls(xs: readonly null[]): number { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n }
function argument(xs: Texts): number { return allNull(xs) ? countTexts(xs) : 9 }
function argumentClaimed(xs: Texts): number { return allNull(xs) ? countNulls(xs) : 9 }
function inField(xs: Texts, d: Texts): { readonly xs: Texts } { if (allNull(xs)) { return { xs } } return { xs: d } }
function inElement(xs: Texts, d: Texts): readonly Texts[] { if (allNull(xs)) { return [xs, d] } return [d] }
function local(xs: Texts): Texts { if (allNull(xs)) { const ys: Texts = xs; return ys } return [] }
function assigned(xs: Texts): Texts { let ys: Texts = []; if (allNull(xs)) { ys = xs } return ys }
// A tested `||` or `&&` whose value has no emission tests each operand where it is held: `d` has no conversion to the type of
// `xs || d`, the type claimed of `xs`, which is never falsy. Alone, such an `||` or `&&` is refused.
function testedOr(xs: Texts, d: Texts): number { if (allNull(xs)) { return xs || d ? 1 : 2 } return 9 }
function testedAnd(xs: Texts, c: boolean): number { if (allNull(xs)) { return xs && c ? 1 : 2 } return 9 }
function testedOrClaimed(xs: Texts, d: readonly null[]): number { if (allNull(xs)) { return xs || d ? 1 : 2 } return 9 }
// A spread takes the elements, not the array: it is read at the type claimed.
function spreadItem(xs: Texts): Texts { return allNull(xs) ? [...xs, "z"] : [] }
function spreadOrElse(xs: Texts | undefined, d: Texts): Texts { return nullOr(xs) ? [...(xs ?? d), "z"] : [] }

export const liedEvery = forEvery(["q"])
export const trueEvery = forEvery([null])
export const liedAll = forAll([null, "q"])
export const trueAll = forAll([null, null])
export const trueBack = back(["q"])
export const liedOptional = optional(["q"])
export const trueOptional = optional([null])
export const trueOptionalNull = optional(null)
export const trueOptionalBack = optionalBack(["q"])
export const liedSlot = slot({ v: "q", n: 1 })
export const trueSlot = slot({ v: null, n: 1 })
export const trueSlotN = slotN({ v: "q", n: 1 })
export const liedSlotWhole = slotWhole({ v: "q", n: 1 })
export const trueSlotWhole = slotWhole({ v: null, n: 1 })
export const liedSlots = slots([{ v: "q", n: 1 }])
export const trueSlots = slots([{ v: null, n: 1 }])
export const liedPair = pair(["q", 1])
export const truePair = pair([null, 1])
export const liedEntries = entries({ v: "q", n: 1 })
export const trueEntries = entries({ v: null, n: 1 })
export const liedCalled = called("q")
export const trueCalled = called(null)
export const trueExtra = extra({ v: "q", n: 1 })
export const trueExtraWhole = extraWhole({ v: "q", n: 1 })
export const liedUnread = unread(["q"])
export const trueUnread = unread([null])
export const liedOtherMember = otherMember(["q", 1])
export const trueOtherMember = otherMember([null, 1])
export const liedEntryN = entryN({ v: "q", n: 1 })
export const trueEntryN = entryN({ v: null, n: 1 })
export const trueOptionalTest = optionalTest(["q"])
export const trueSlotLand = slotLand({ v: "q", n: 1 })
export const trueNoted = noted({ v: null, note: undefined })
export const liedNoted = noted({ v: "q", note: undefined })
export const trueOrElse = orElse(["q"], ["d"])
export const trueOrElseUndef = orElse(undefined, ["d"])
export const trueOrElseNil = orElseNil(["q"], ["d"])
export const trueOrElseNilUndef = orElseNil(undefined, ["d"])
export const trueOrNil = orNil(["q"], ["d"])
export const trueOrNilUndef = orNil(undefined, ["d"])
export const trueOrElseNilNull = orElseNil(null, ["d"])
export const trueOrNilNull = orNil(null, ["d"])
export const trueOrElseUndefs = orElseUndefs(["q"], ["d"])
export const trueOrElseUndefsNull = orElseUndefs(null, ["d"])
export const trueOrElseNulls = orElseNulls(["q", undefined], ["d"])
export const trueOrElseNils = orElseNils(["q"], ["d"])
export const trueOrElseSlot = orElseSlot({ v: "q", n: 1 }, { v: "d", n: 0 })
export const trueOrElsePair = orElsePair(["q", 1], ["d", 0])
export const trueOrElseMap = orElseMap({ v: "q", n: 1 }, false)
export const trueOrElseMapUndef = orElseMap({ v: "q", n: 1 }, true)
export const trueOrElseOption = orElseOption(["q"], undefined)
export const trueOrElseOptionNull = orElseOption(null, ["d"])
export const trueOrElseEither = orElseEither(["q"], undefined)
export const trueOrOption = orOption(["q"], undefined)
export const trueOrElseHeld = orElseHeld({ xs: ["q"] }, ["d"])
export const trueOrElseMember = orElseMember([["q"], 1], ["d"])
export const trueOrElseElement = orElseElement([["q"]], ["d"])
export const trueOrElseGiven = orElseGiven(["d"])
export const trueOrElseChain = orElseChain(["q"], undefined, ["d"])
export const trueOrElseN = orElseN({ v: "q", n: 1 }, { v: "d", n: 0 })
export const trueOrElseTest = orElseTest(["q"], ["d"])
export const liedOrElseClaimed = orElseClaimed(["q"], [])
export const trueOrElseClaimed = orElseClaimed([null], [])
export const liedOrNilClaimed = orNilClaimed(["q"], [])
export const trueOrNilClaimed = orNilClaimed([null], [])
export const liedOrElseResult = orElseResult(["q"], ["d"])
export const trueOrElseResult = orElseResult([null], ["d"])
export const trueOrElseLoop = orElseLoop(["q", null], ["d"])
export const trueOnRight = onRight(["q"], undefined)
export const trueChosen = chosen(["q"], true, ["d"])
export const trueArgument = argument(["q"])
export const liedArgumentClaimed = argumentClaimed(["q"])
export const liedInField = inField(["q"], [])
export const trueInField = inField([null], [])
export const trueInElement = inElement(["q"], [])
export const trueLocal = local(["q"])
export const trueAssigned = assigned(["q"])
export const liedSpreadItem = spreadItem(["q"])
export const trueSpreadItem = spreadItem([null])
export const trueSpreadOrElse = spreadOrElse(["q"], ["d"])
export const trueTestedOr = testedOr(["q"], ["d"])
export const trueTestedAnd = testedAnd(["q"], true)
export const liedTestedOrClaimed = testedOrClaimed(["q"], [])
export const trueTestedOrClaimed = testedOrClaimed([null], [])
