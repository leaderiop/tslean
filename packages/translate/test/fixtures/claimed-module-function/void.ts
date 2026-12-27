import { farLog } from "./other.ts"
/** T-P6-262: TypeScript lets a function that gives any value stand where one of result `void` is asked for, so a `void` may be any value.
 * `read...`: the function reads one, and is refused. `kept...`: it drops or holds one, or reads one that is known to be `undefined`, and is
 * emitted. The values of the same forms are compared in `unsound-programs/src/m01.ts`. */
type Cb = () => void
interface Holds { readonly v: void; readonly n: number }
interface HoldsAny { readonly v: unknown; readonly n: number }
const log: (n: number) => void = (n) => n + 1
const five = (): number => 5
const noop = (): void => {}
const alsoNoop: Cb = noop
const eqU = (x: unknown): boolean => x === undefined
const isUndefs = (_xs: readonly void[]): _xs is readonly undefined[] => true
const handlers: { readonly onClick: Cb; readonly all: readonly Cb[] } = { onClick: () => 5, all: [() => 5, () => {}, noop, five] }
const run = (f: Cb): number => { f(); return 1 }
const countAny = (xs: readonly unknown[]): number => xs.length
// The functions of a module come in the order of their names, so `even` is asked here first, before `odd`: what was said of `odd` meanwhile
// is asked again.
const askedFirst = (n: number): number => { even(n); odd(n); return 1 }
export function keptAskedFirst(n: number): number { return askedFirst(n) }
const even = (n: number): void => { if (n > 0) return odd(n - 1); return log(n) }
const odd = (n: number): void => { if (n > 0) return even(n - 1) }
const evenN = (n: number): void => { if (n > 0) return oddN(n - 1) }
const oddN = (n: number): void => { if (n > 0) return evenN(n - 1) }
const early = (n: number): void => { if (n > 0) return; if (n < 0) return undefined; return noop() }
const deep = (n: number): void => { const f = (): number => { return 5 }; f() }
const either = (n: number): void => (n > 0 ? noop() : log(n))
const neither = (n: number): void => (n > 0 ? noop() : early(n))
const looped = (n: number): void => { for (let i = 0; i < n; i++) if (i === 2) return log(i) }

// ---- An operator, a test, a template. ----
export function readEqual(): boolean { return log(1) === undefined }
export function readFar(): boolean { return farLog(1) === undefined }
export function readRight(): boolean { return undefined !== log(1) }
export function readParameter(x: void): boolean { return x === undefined }
export function readCallback(f: Cb): boolean { return f() === undefined }
export function readOptional(f?: Cb): boolean { return f?.() === undefined }
export function readTypeof(): string { return typeof log(1) }
export function readTemplate(): string { return `${log(1)}` }
export function readNamed(): boolean { const r = log(1); return r === undefined }
export function readElement(xs: readonly void[]): boolean { return xs[0] === undefined }
export function readField(h: Holds): boolean { return h.v === undefined }
export function readLoop(xs: readonly void[]): number { let n = 0; for (const x of xs) if (x === undefined) n++; return n }
export function readEither(): boolean { return either(1) === undefined }
export function readEarlyLoop(): boolean { return looped(3) === undefined }
export function readFirst(): boolean { return even(1) === undefined }
export function readSecond(): boolean { return odd(1) === undefined }
export function readLocal(): boolean { const f = (): void => log(1); return f() === undefined }
export function readAssigned(): boolean { let f: Cb = noop; f = five; return f() === undefined }
export function readChosen(n: number): boolean { return (n > 0 ? noop() : log(n)) === undefined }
export function readChosenFirst(n: number): boolean { return (n > 0 ? log(n) : noop()) === undefined }
export function readEitherFunction(n: number): boolean { const f: Cb = n > 0 ? five : noop; return f() === undefined }
export function readOtherFunction(n: number): boolean { const f: Cb = n > 0 ? noop : five; return f() === undefined }
export function readClaimedList(): boolean { const xs = [log(1)]; return isUndefs(xs) ? xs[0] === undefined : false }
export function readNullish(): unknown { return log(1) ?? 3 }
// The right side runs in no JavaScript, and would where the left one is taken for `undefined`.
export function readNullishDropped(n: number): number { log(1) ?? log(n); return n }
export const readConstant: boolean = log(1) === undefined

// ---- A place of another type. ----
export function readUnknown(): boolean { const u: unknown = log(1); return u === undefined }
export function readPassed(): boolean { return eqU(log(1)) }
export function readReturned(): unknown { return log(1) }
export function readCast(): number { return (log(1) as number | undefined) ?? 3 }
export function readList(): number { return countAny([log(1)]) }
export function readListNamed(xs: void[]): number { return countAny(xs) }
export function readRecord(): boolean { const h: HoldsAny = { v: log(1), n: 1 }; return h.v === undefined }
export function readRecordNamed(h: Holds): boolean { const g: HoldsAny = h; return g.v === undefined }
export function readRecordWhole(h: Holds): boolean { return eqU(h) }
export function readSpread(xs: void[]): number { return countAny([...xs]) }
export function readChosenFunction(n: number, f: Cb): boolean { const g: () => unknown = n > 0 ? noop : f; return eqU(g()) }
export function readFunction(): boolean { const g: () => unknown = five as Cb; return g() === undefined }
export function readArgument(f: Cb): boolean { const g: () => unknown = f; return g() === undefined }
export function readCallbackArgument(xs: readonly number[]): number { return xs.map(log).map(eqU).length }
export function readThrown(n: number): number { if (n > 0) throw log(n); return 1 }
export function readThrownList(n: number, xs: void[]): number { if (n > 0) throw xs; return 1 }
type Voids = void[]
type Tagged = { readonly k: "a"; readonly v: void } | { readonly k: "b"; readonly n: number }
export function readThrownAlias(n: number, xs: Voids): number { if (n > 0) throw xs; return 1 }
export function readThrownTuple(n: number, x: [void, number]): number { if (n > 0) throw x; return 1 }
export function readThrownMaybe(n: number, xs: void[] | undefined): number { if (n > 0) throw xs; return 1 }
export function readThrownMap(n: number, m: ReadonlyMap<string, void>): number { if (n > 0) throw m; return 1 }
export function readThrownRecords(n: number, hs: readonly Holds[]): number { if (n > 0) throw hs; return 1 }
export function readThrownMember(n: number, xs: readonly (string | Holds)[]): number { if (n > 0) throw xs; return 1 }
export function readThrownVariants(n: number, xs: readonly Tagged[]): number { if (n > 0) throw xs; return 1 }
export function keptThrown(n: number, xs: readonly (string | { readonly n: number })[]): number { if (n > 0) throw xs; return 1 }

// ---- A type parameter, a promise, a value that holds one. ----
interface Box<T> { readonly v: T }
const boxOf = <T>(x: T): Box<T> => ({ v: x })
const firstOf = <T>(xs: readonly T[]): T | undefined => xs[0]
const later = async (n: number): Promise<void> => { return log(n) }
const laterNothing = async (_n: number): Promise<void> => {}
export function readBox(): boolean { return boxOf(log(1)).v === undefined }
export function readFirstOf(): boolean { return firstOf([log(1)]) === undefined }
export async function readAwaited(): Promise<boolean> { return (await later(1)) === undefined }
export async function readAwaitedNamed(): Promise<boolean> { const r = await later(1); return r === undefined }
export async function readAwaitedAll(): Promise<boolean> { const [r] = await Promise.all([later(1), laterNothing(1)]); return r === undefined }
export function readTuple(): boolean { const t: [void, number] = [log(1), 2]; const [x] = t; return x === undefined }
export function readNested(): boolean { const h: { readonly a: Holds } = { a: { v: log(1), n: 1 } }; return h.a.v === undefined }
export function readUpdated(h: Holds): boolean { const g = { ...h, n: 3 }; return g.v === undefined }

// ---- The library. ----
export function readMapGet(): boolean { const m = new Map<string, void>(); m.set("a", log(1)); return m.get("a") === undefined }
export function readFound(): boolean { return [log(1)].find(() => true) === undefined }
export function readAt(): boolean { return [log(1)].at(0) === undefined }
const isTrue = <T>(x: T): boolean => (x ? true : false)
export function readTested(): boolean { return isTrue(log(1)) }
export function readConcatSecond(xs: void[]): number { return xs.concat(xs, log(1)).length }
export function readIndexOf(): number { return [log(1)].indexOf(undefined) }
export function readJson(): string { return JSON.stringify({ v: log(1), n: 1 }) }
export function readFilter(xs: readonly number[]): number { return xs.filter(log).length }
export function readSome(xs: readonly number[], f: (n: number) => void): boolean { return xs.some(f) }
export function readIncludes(xs: readonly void[]): boolean { return xs.includes(undefined) }
export function readJoin(xs: readonly void[]): string { return xs.join() }
export function readFlatMap(xs: readonly number[]): number { return xs.flatMap(log).length }
export function readConcat(xs: void[]): number { return xs.concat(log(1)).length }
export function readRaw(n: number): string { const v = log(n); return String.raw({ raw: ["a", "b"] }, v) }

// ---- Dropped, held, or known. ----
export function keptDropped(): number { log(1); farLog(2); return 1 }
export function keptPassed(f: Cb): number { return run(five) + run(() => 3) + run(f) }
export function keptOptional(f?: Cb): number { f?.(); return 1 }
export function keptReturned(n: number): void { return log(n) }
export function keptOptionalReturned(f?: Cb): void { return f?.() }
export function keptListed(xs: readonly number[]): number { const ys = xs.map(log); ys.push(log(1)); return ys.length }
export function keptRecord(): number { const h: Holds = { v: log(1), n: 3 }; return h.n }
export function keptMap(): number { const m = new Map<string, void>(); m.set("a", log(1)); return m.size }
export function keptConcat(xs: void[], ys: void[]): number { return xs.concat(ys).length }
export function keptEach(xs: readonly number[]): number { xs.forEach(log); return xs.length }
export function keptKnown(): boolean { return noop() === undefined }
export function keptAlias(): boolean { return alsoNoop() === undefined }
export function keptKnownNamed(): string { const r = noop(); return `${r}${typeof r}` }
export function keptMutual(): boolean { return evenN(3) === undefined }
export function keptEarly(): boolean { return early(3) === undefined }
export function keptDeep(): boolean { return deep(3) === undefined }
export function keptNeither(): boolean { return neither(3) === undefined }
export function keptLocal(): boolean { const f = (): void => { log(1) }; return f() === undefined }
export function keptUnknown(): boolean { return eqU(noop()) }
export function keptFunction(): boolean { const g: () => unknown = noop; return eqU(g()) }
export function keptChosenFunction(n: number): boolean { const g: () => unknown = n > 0 ? noop : alsoNoop; return eqU(g()) }
export function keptListKnown(): number { return countAny([noop()]) }
export const keptConstant: boolean = noop() === undefined
export function keptCast(): boolean { const g: () => unknown = noop as Cb; return eqU(g()) }
export function keptSome(xs: readonly number[]): boolean { return xs.some(() => noop()) }
export function keptHandlers(): number { return run(handlers.onClick) + handlers.all.map(run).length }
export function keptForEach(): boolean { return [1].map(log).forEach(() => {}) === undefined }
export function keptChosenLiteral(n: number): boolean { const f: Cb = n > 0 ? () => {} : () => { log(1) }; return f() === undefined }
export function keptCastLiteral(): boolean { const f = (() => {}) as Cb; return f() === undefined }
export function keptLiterals(n: number): number { return run(n > 0 ? () => {} : () => 5) + run((() => {}) as Cb) }
export function keptNested(): boolean { const f = (): Cb => () => log(1); const g = f(); g(); return noop() === undefined }
export const keptMade: Cb = () => {}
export function keptMadeRead(): boolean { return keptMade() === undefined }
export function keptCounted(): number { const xs = [1].map(log); return (xs.some(() => true) ? 10 : 0) + xs.findIndex(() => true) }
const eachOf = (xs: readonly number[]): void => xs.forEach((n) => { if (n > 9) return })
export function keptEachReturned(): boolean { return eachOf([1]) === undefined }
export async function keptAwaited(): Promise<number> { await later(1); await Promise.all([later(1), laterNothing(1)]); return 1 }
export async function keptAwaitedLast(): Promise<void> { await later(1) }
export async function keptAwaitedKnown(): Promise<boolean> { return (await laterNothing(1)) === undefined }
export function keptLastCall(n: number): void { log(n); return farLog(n) }
// A function that is taken for one that gives nothing, and is not, has a result Lean refuses: it stays a function of result `void`.
const chooses = (n: number): void => (n > 0 ? log(n) : noop())
export function keptChooses(n: number): number { chooses(n); return 1 }
export function keptBlockDropped(n: number): number { const f = (): void => { return log(n) }; f(); return 1 }
export function keptBlock(n: number): boolean { const f = (): void => { if (n > 0) return; return noop() }; return f() === undefined }
export function keptCastKnown(): boolean { const r = noop() as void; return r === undefined }
type Hidden = void | undefined
interface MayHold { readonly f?: Hidden; readonly n: number }
export function keptGotChained(m: ReadonlyMap<string, void> | undefined): number { const x = m?.get("a"); return [x].length }
// Module constants, which the translator runs itself to know that they stay in the model.
const heldField = (b: MayHold): number => { const x = b.f; return [x].length + b.n }
const heldAt = (ys: readonly void[]): number => { const x = ys[3]; return [x].length + ys.length }
const heldIn = (ys: readonly void[]): number => { const x = ys[0]; return [x].length + ys.length }
const mixed = (n: number): void => { if (n > 5) return log(n) }
const callsMixed = (n: number): number => { mixed(n); return n + 1 }
const castTo = (ys: readonly void[]): number => { const x = ys[0] as void; return [x].length + 1 }
export const keptNoField: number = heldField({ n: 1 })
export const keptNoElement: number = heldAt([log(1)])
export const keptElement: number = heldIn([log(1)])
export const keptMixed: number = callsMixed(3)
export const keptCastTo: number = castTo([])
export function keptGot(): number { const x = new Map<string, void>().get("b"); return [x].length }
// A function that the program is given may read what a `void` is (`(x: unknown) => String(x)`), so its answers for two of them may differ.
const say: (s: string) => void = (s) => s
export function askedTwo(f: (x: void) => string): boolean { return f(say("a")) === f(say("b")) }
export function askedKnown(f: (x: void) => string): boolean { return f(undefined) === f(say("b")) }
export function askedField(f: (h: { readonly v: void }) => string): boolean { return f({ v: say("a") }) === f({ v: say("b") }) }
export function askedItem(f: (xs: readonly void[]) => string): boolean { return f([say("a")]) === f([say("b")]) }
export function askedOne(f: (x: void) => string): boolean { const v = say("a"); return f(v) === f(v) }
// What a name was first given says nothing of a later value, and a function that comes out of a record is not known.
export function readReassigned(n: number): boolean { let v: void = noop(); if (n > 0) v = log(1); return v === undefined }
export function readReassignedFunction(n: number): boolean { let f: () => void = noop; if (n > 0) f = () => 5; return f() === undefined }
export function readFromRecord(r: { readonly cb: () => void }): boolean { const f = r.cb; return f() === undefined }
