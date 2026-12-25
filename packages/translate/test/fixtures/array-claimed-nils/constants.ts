/** T-P6-197: a module constant whose initialiser calls a function that reads a container a type predicate claims holds something
 * else: `lied…` where the claim is false of what is read, `true…` where it is true or is not checked. */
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
