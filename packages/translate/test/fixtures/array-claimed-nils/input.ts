/** T-P6-197: a container (an array, a record, a tuple, a map, a function) a written type predicate claims holds something else, a
 * nil, one kind or one variant, true or false of what it holds, read in every way a container is. Each function is run in Node
 * by the test and `#guard`ed on the emitted Lean. */

type Texts = readonly (string | null)[]
type Boths = readonly (string | null | undefined)[]
type Mixed = readonly (string | number)[]
type Opt = readonly (string | null)[] | null
interface Box { readonly xs: Texts; readonly n: number }
type A = { readonly k: "a"; readonly n: number }
type B = { readonly k: "b"; readonly s: string }
type U = A | B

const isNull = (x: string | null): x is null => x !== ""
const isNullOf = (x: string | null | undefined): x is null => x !== undefined
const isUndefOf = (x: string | null | undefined): x is undefined => x !== null
const isText = (x: string | null): x is string => x !== ""
const isNum = (x: string | number): x is number => x !== ""
const isA = (x: U): x is A => x.k !== "b" || x.s !== ""
const allNull = (xs: Texts): xs is readonly null[] => xs.length > 0
const allText = (xs: Texts): xs is readonly string[] => xs.length > 0
const allNullOf = (xs: Boths): xs is readonly null[] => xs.length > 0
const allUndefOf = (xs: Boths): xs is readonly undefined[] => xs.length > 0
const allNullable = (xs: Boths): xs is readonly (string | null)[] => xs.length > 0
const allNum = (xs: Mixed): xs is readonly number[] => xs.length > 0
const allA = (xs: readonly U[]): xs is readonly A[] => xs.length > 0
const optNull = (xs: Opt): xs is readonly null[] | null => xs === null || xs.length > 0
const optNow = (xs: Opt): xs is readonly null[] => xs === null || xs.length > 0
const deepNull = (xs: readonly Texts[]): xs is readonly (readonly null[])[] => xs.length > 0

export function forEvery(xs: Texts): number { if (xs.every(isNull)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 9 }
export function forAll(xs: Texts): number { if (allNull(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function forUnused(xs: Texts): number { if (allNull(xs)) { let n = 0; for (const _ of xs) { n = n + 1 } return n } return 9 }
export function forLet(xs: Texts): number { if (allNull(xs)) { let n = 0; for (let x of xs) { if (x) n = n + 1; x = null; if (x === null) n = n + 10 } return n } return 9 }
export function forWritten(xs: Texts): number { if (allText(xs)) { let n = 0; for (let x of xs) { x = x + "a"; n = n + x.length } return n } return 9 }
export function forLabel(xs: Texts, m: number): number { if (allNull(xs)) { let n = 0; outer: for (const x of xs) { for (const y of [1, 2]) { if (y > m) continue outer; if (x) n = n + 1 } } return n } return 9 }
export function forBreak(xs: Texts, m: number): number { if (allNull(xs)) { let n = 0; outer: for (const x of xs) { for (const y of [1, 2]) { if (y > m) break outer; if (x === null) n = n + 1 } } return n } return 9 }
export function forReturn(xs: Texts): string { if (allNull(xs)) { for (const x of xs) { if (x === null) return "nil"; return "text" } } return "none" }
export function forTry(xs: Texts): number { let n = 0; if (allNull(xs)) { try { for (const x of xs) { if (x) n = n + 1 } } catch { n = 100 } } return n }
export function forTypeof(xs: Texts): string { if (allNull(xs)) { for (const x of xs) { return typeof x } } return "none" }
export function forNullOf(xs: Boths): number { if (allNullOf(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function forUndefOf(xs: Boths): number { if (allUndefOf(xs)) { let n = 0; for (const x of xs) { if (x === undefined) n = n + 1 } return n } return 9 }
export function everyNullOf(xs: Boths): number { if (xs.every(isNullOf)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function everyUndefOf(xs: Boths): number { if (xs.every(isUndefOf)) { let n = 0; for (const x of xs) { if (x === undefined) n = n + 1 } return n } return 9 }
export function forNullable(xs: Boths): number { if (allNullable(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function forText(xs: Texts): number { if (allText(xs)) { let n = 0; for (const x of xs) { n = n + x.length } return n } return 9 }
export function forTextTest(xs: Texts): number { if (allText(xs)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 9 }
export function everyText(xs: Texts): number { if (xs.every(isText)) { let n = 0; for (const x of xs) { n = n + x.length } return n } return 9 }
export function provenText(xs: Texts): number { if (xs.every((x) => x !== null)) { let n = 0; for (const x of xs) { n = n + x.length } return n } return 9 }
export function forNum(xs: Mixed): number { if (allNum(xs)) { let n = 0; for (const x of xs) { n = n + x } return n } return 9 }
export function everyNum(xs: Mixed): number { if (xs.every(isNum)) { let n = 0; for (const x of xs) { if (typeof x === "number") n = n + 1 } return n } return 9 }
export function forA(xs: readonly U[]): number { if (allA(xs)) { let n = 0; for (const x of xs) { n = n + x.n } return n } return 9 }
export function forTag(xs: readonly U[]): string { if (allA(xs)) { for (const x of xs) { return x.k } } return "none" }
export function everyA(xs: readonly U[]): number { if (xs.every(isA)) { let n = 0; for (const x of xs) { n = n + x.n } return n } return 9 }
export function forDeep(xs: readonly Texts[]): number { if (deepNull(xs)) { let n = 0; for (const x of xs) for (const y of x) { if (y === null) n = n + 1 } return n } return 9 }
export function forOpt(xs: Opt): number { if (optNull(xs)) { if (xs === null) return 5; let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function forOptNow(xs: Opt): number { if (optNow(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function forField(b: Box): number { if (allNull(b.xs)) { let n = 0; for (const x of b.xs) { if (x === null) n = n + 1 } return n } return 9 }
export function fieldEvery(b: Box): number { if (b.xs.every(isNull)) { let n = 0; for (const x of b.xs) { if (x) n = n + 1 } return n } return 9 }
export function forElement(xs: readonly Texts[]): number { const x = xs[0]; if (x !== undefined && allNull(x)) { let n = 0; for (const y of x) { if (y) n = n + 1 } return n } return 9 }
export function forLocal(xs: Texts): number { const ys: Texts = xs; if (allNull(ys)) { let n = 0; for (const x of ys) { if (x) n = n + 1 } return n } return 9 }
export function alias(xs: Texts): number { if (allNull(xs)) { const ys = xs; let n = 0; for (const x of ys) { if (x) n = n + 1 } return n } return 9 }
export function spread(xs: Texts): number { if (allNull(xs)) { let n = 0; for (const x of [...xs]) { if (x === null) n = n + 1 } return n } return 9 }
export function spreadBack(xs: Texts): Texts { if (allNull(xs)) { return [...xs, "z"] } return [] }
export function back(xs: Texts): Texts { if (allNull(xs)) { return xs } return [] }
export function backText(xs: Texts): Texts { if (allText(xs)) { return xs } return [] }
export function returnedNull(xs: Texts): readonly null[] { if (allNull(xs)) { return xs } return [] }
export function returnedText(xs: Texts): readonly string[] { if (allText(xs)) { return xs } return [] }
export function countNull(xs: readonly null[]): number { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n }
export function passed(xs: Texts): number { return allNull(xs) ? countNull(xs) : 9 }
export function countAll(xs: Texts): number { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n }
export function passedBack(xs: Texts): number { return allNull(xs) ? countAll(xs) : 9 }
export function mapped(xs: Texts): readonly number[] { return allNull(xs) ? xs.map((x) => (x ? 1 : 2)) : [] }
export function someNull(xs: Texts): boolean { return allNull(xs) ? xs.some((x) => x === null) : false }
export function someText(xs: Texts): boolean { return allText(xs) ? xs.some((x) => x.length > 0) : false }
export function filtered(xs: Texts): number { return allNull(xs) ? xs.filter((x) => x === null).length : 9 }
export function lengthOf(xs: Texts): number { return allNull(xs) ? xs.length : 9 }
export function firstText(xs: Texts): string { if (allText(xs)) { const [a] = xs; return a ?? "z" } return "none" }
export function at0Text(xs: Texts): string { if (allText(xs)) { return xs[0] ?? "z" } return "none" }
export function closure(xs: Texts): number { if (allNull(xs)) { const f = (): number => { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n }; return f() } return 9 }

// Records, tuples, maps and functions.
interface Slot { readonly v: string | null; readonly n: number }
interface NullSlot { readonly v: null; readonly n: number }
interface TextSlot { readonly v: string; readonly n: number }
interface Gen<T> { readonly v: T }
interface Deep { readonly b: Slot }
interface NDeep { readonly b: NullSlot }
interface Held { readonly xs: readonly (string | null)[] }
interface NullHeld { readonly xs: readonly null[] }
type Pair = readonly [string | null, number]
const isNullSlot = (b: Slot): b is NullSlot => b.n > 0
const isAnd = (b: Slot): b is Slot & { readonly v: null } => b.n > 0
const isT = (b: Slot): b is TextSlot => b.n > 0
const isG = (b: Gen<string | null>): b is Gen<null> => b.v !== ""
const isD = (b: Deep): b is NDeep => b.b.n > 0
const isX = (b: Held): b is NullHeld => b.xs.length > 0
const isP = (p: Pair): p is readonly [null, number] => p[1] > 0
const isMap = (s: ReadonlyMap<string, string | null>): s is ReadonlyMap<string, null> => s.size > 0
const isFn = (f: () => string | null): f is () => null => f() !== ""
const isLiteralA = (xs: readonly string[]): xs is readonly "a"[] => xs.length > 0
const isEmptyArr = (xs: readonly string[]): xs is readonly ""[] => xs.length > 0
const isNever = (xs: readonly string[]): xs is readonly never[] => xs.length > 0
const isArrN = (xs: readonly Slot[]): xs is readonly NullSlot[] => xs.length > 0
const isUnk = (xs: readonly unknown[]): xs is readonly null[] => xs.length > 0
const isUnkS = (xs: readonly unknown[]): xs is readonly string[] => xs.length > 0
const isUndefEl = (xs: readonly (string | undefined)[]): xs is readonly undefined[] => xs.length > 0

export function recField(b: Slot): number { return isNullSlot(b) ? (b.v ? 1 : 2) : 9 }
export function recIs(b: Slot): boolean { return isNullSlot(b) ? b.v === null : false }
export function recAnd(b: Slot): boolean { return isAnd(b) ? b.v === null : false }
export function recAndN(b: Slot): number { return isAnd(b) ? b.n : 9 }
export function recN(b: Slot): number { return isNullSlot(b) ? b.n : 9 }
export function recText(b: Slot): string { return isT(b) ? typeof b.v : "none" }
export function recTest(b: Slot): number { return isT(b) ? (b.v ? 1 : 2) : 9 }
export function recBack(b: Slot): Slot { return isNullSlot(b) ? b : { v: "z", n: 0 } }
export function recUpdate(b: Slot): Slot { return isNullSlot(b) ? { ...b, n: 7 } : { v: "z", n: 0 } }
export function recDestr(b: Slot): boolean { if (isNullSlot(b)) { const { v } = b; return v === null } return false }
export function gen(b: Gen<string | null>): boolean { return isG(b) ? b.v === null : false }
export function deep(b: Deep): boolean { return isD(b) ? b.b.v === null : false }
export function recXs(b: Held): number { if (isX(b)) { let n = 0; for (const x of b.xs) { if (x === null) n = n + 1 } return n } return 9 }
export function pair0(p: Pair): boolean { return isP(p) ? p[0] === null : false }
export function pair1(p: Pair): number { return isP(p) ? p[1] : 9 }
export function pairDestr(p: Pair): boolean { if (isP(p)) { const [a] = p; return a === null } return false }
export function pairBack(p: Pair): Pair { return isP(p) ? p : ["z", 0] }
export function litArr(xs: readonly string[]): number { if (isLiteralA(xs)) { let n = 0; for (const x of xs) { if (x === "a") n = n + 1 } return n } return 9 }
export function emptyArr(xs: readonly string[]): number { if (isEmptyArr(xs)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 9 }
export function neverArr(xs: readonly string[]): number { if (isNever(xs)) { let n = 0; for (const x of xs) { n = n + 1 } return n } return 9 }
export function boxes(xs: readonly Slot[]): number { if (isArrN(xs)) { let n = 0; for (const x of xs) { if (x.v === null) n = n + 1 } return n } return 9 }
export function boxElem(xs: readonly Slot[]): number { let n = 0; for (const x of xs) { if (isNullSlot(x)) { if (x.v === null) n = n + 1 } } return n }
export function undefEl(xs: readonly (string | undefined)[]): number { if (isUndefEl(xs)) { let n = 0; for (const x of xs) { if (x === undefined) n = n + 1 } return n } return 9 }
export function fnRes(s: string | null): boolean { const f = (): string | null => s; return isFn(f) ? f() === null : false }
export function mapLoopE(a: string | null): number { const s: ReadonlyMap<string, string | null> = new Map<string, string | null>([["k", a]]); if (isMap(s)) { let n = 0; for (const e of s) { if (e[1] === null) n = n + 1 } return n } return 9 }
export function unkLoop(a: string | null): number { const xs: readonly unknown[] = [a]; if (isUnk(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 9 }
export function unkTest(a: string | null): number { const xs: readonly unknown[] = [a]; if (isUnkS(xs)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 9 }
export function recordOpt(b: Slot | null): boolean { const p = (q: Slot | null): q is NullSlot | null => q !== null; return p(b) && b !== null ? b.v === null : false }

// More places a claimed container is read from, and shapes it has.
interface Wide { readonly v: null; readonly n: number; readonly extra: string }
const isWide = (b: Slot): b is Slot & { readonly extra: string } => b.n > 0
const isClaimedWide = (b: Slot): b is Wide => b.n > 0
const isPlain = (x: Texts | null | undefined): x is readonly null[] | null | undefined => x !== null
const isSome = (x: Texts | null | undefined): x is readonly null[] => x !== null && x !== undefined
const deepUnknown = (xs: readonly unknown[]): xs is readonly (readonly null[])[] => xs.length > 0
const nullMap = (m: ReadonlyMap<string, string | null>): m is ReadonlyMap<string, null> => m.size > 0
const isSingle = (p: readonly [string | null]): p is readonly [null] => p.length > 0
const slotPairs = (ps: readonly (readonly [Slot, number])[]): ps is readonly (readonly [NullSlot, number])[] => ps.length > 0
export function wideN(b: Slot): number { return isWide(b) ? b.n : 9 }
export function wideBack(b: Slot): Slot { return isWide(b) ? b : { v: "z", n: 0 } }
export function wideV(b: Slot): boolean { return isClaimedWide(b) ? b.v === null : false }
// A claim that also adds a field (T-P6-225): the value is what is claimed, without that field.
export function wideNamed(b: Slot): boolean { if (isClaimedWide(b)) { const c = b; return c.v === null } return false }
export function wideGiven(b: Slot): boolean { if (isClaimedWide(b)) { const f = () => b; return f().v === null } return false }
export function elementLocal(xs: readonly Texts[]): number { if (xs[0] !== undefined && allNull(xs[0])) { const x = xs[0]; let n = 0; for (const y of x) { if (y) n = n + 1 } return n } return 9 }
export function optionBoth(x: Texts | null | undefined): number { if (isPlain(x)) { if (x === undefined) return 5; if (x === null) return 6; let n = 0; for (const y of x) { if (y === null) n = n + 1 } return n } return 9 }
export function optionPassed(x: Texts | null | undefined): number { const f = (y: readonly null[] | null | undefined): number => { let n = 0; if (y !== null && y !== undefined) for (const z of y) { if (z === null) n = n + 1 } return n }; return isPlain(x) ? f(x) : 9 }
export function optionNow(x: Texts | null | undefined): number { if (isSome(x)) { let n = 0; for (const y of x) { if (y === null) n = n + 1 } return n } return 9 }
export function optionTest(x: Texts | null): number { return optNull(x) ? (x ? 1 : 2) : 9 }
export function unknownDeep(a: string | null): number { const xs: readonly unknown[] = [[a]]; if (deepUnknown(xs)) { let n = 0; for (const x of xs) for (const y of x) { if (y === null) n = n + 1 } return n } return 9 }
export function mapSize(a: string | null): number { const m: ReadonlyMap<string, string | null> = new Map<string, string | null>([["k", a]]); return nullMap(m) ? m.size : 9 }
export function single(p: readonly [string | null]): boolean { return isSingle(p) ? p[0] === null : false }
export function pairsOf(ps: readonly (readonly [Slot, number])[]): number { if (slotPairs(ps)) { let n = 0; for (const p of ps) { if (p[0].v === null) n = n + p[1] } return n } return 9 }
export function heldField(b: Deep): number { return isNullSlot(b.b) ? (b.b.v ? 1 : 2) : 9 }
export function fnOption(s: string | null, c: boolean): boolean { const f: (() => string | null) | undefined = c ? (): string | null => s : undefined; return f !== undefined && isFn(f) ? f() === null : false }
// A `filter` or `find` by a claim about the contents of an element (refused until T-P6-197).
interface Coded { readonly k: "a" | "b"; readonly n: number }
export function literalField(us: readonly Coded[]): number { return us.filter((u): u is { readonly k: "a"; readonly n: number } => u.k === "a").length }
export function member(us: readonly (readonly [string, string | number])[]): (readonly [string, string])[] { return us.filter((u): u is readonly [string, string] => typeof u[1] === "string") }
export function memberFound(us: readonly (readonly [string, string | number])[]): (readonly [string, string]) | undefined { return us.find((u): u is readonly [string, string] => typeof u[1] === "string") }
export function filterDeep(xs: readonly Texts[]): number { const ys = xs.filter(allNull); let n = 0; for (const y of ys) for (const z of y) { if (z === null) n = n + 1 } return n }
export function findSlot(xs: readonly Slot[]): number { const y = xs.find(isNullSlot); return y === undefined ? 9 : y.v ? 1 : 2 }
// The union field of a claimed record, itself narrowed to an intersection; a record that only gains a field, read whole.
interface Holder { readonly u: U; readonly v: string | null }
interface NullHolder { readonly u: U; readonly v: null }
const isNullHolder = (h: Holder): h is NullHolder => h.v !== ""
const isMoreA = (u: U): u is A & { readonly more: string } => u.k === "a"
export function memberField(h: Holder): number { return isNullHolder(h) && isMoreA(h.u) ? h.u.n : 9 }
export function wideWhole(b: Slot): number { if (isWide(b)) { const c = b; return c.n } return 9 }
export function recordChain(b: Slot | undefined): number { const p = (q: Slot | undefined): q is NullSlot | undefined => q !== undefined; return p(b) ? b?.n ?? 8 : 9 }
export function recordChainIs(b: Slot | undefined): boolean { const p = (q: Slot | undefined): q is TextSlot | undefined => q !== undefined; return p(b) ? b?.v === undefined : false }
export function recordChainText(b: Slot | undefined): number { const p = (q: Slot | undefined): q is TextSlot | undefined => q !== undefined; return p(b) ? (b?.v ? 1 : 2) : 9 }
// The left operand of `??` lands at the declared type of the result: passed on as it is. A map's values, each one taken to the claim.
export function orElse(xs: Texts | undefined, d: Texts): number { const p = (q: Texts | undefined): q is readonly null[] | undefined => true; if (p(xs)) { const ys = xs ?? d; let n = 0; for (const y of ys) { if (y === null) n = n + 1 } return n } return 9 }
export function mapText(a: string | null): number { const m: ReadonlyMap<string, string | null> = new Map<string, string | null>([["k", a]]); const p = (q: ReadonlyMap<string, string | null>): q is ReadonlyMap<string, string> => q.size > 0; if (p(m)) { let n = 0; for (const e of m) { n = n + e[0].length + e[1].length } return n } return 9 }
