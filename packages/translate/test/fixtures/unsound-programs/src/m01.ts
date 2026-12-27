// T-P6-262: a function of the module, declared with a type that says less of it: `void` where it gives a value, or fewer parameters
const log: (n: number) => void = (n) => n + 1
const five = (): number => 5
const noop = (): void => {}
type Cb = () => void
const eqU = (x: unknown): boolean => x === undefined
const sameT = <T>(x: T): T => x
const apply = <T>(f: () => T): T => f()
const takesV = (x: void): number => (x === undefined ? 1 : 2)
const run = (f: Cb): number => { f(); return 1 }
const each = (xs: readonly number[], f: (x: number) => void): number => { for (const x of xs) f(x); return xs.length }
// one that never gives a value, as long as the other does not
const even = (n: number): void => { if (n > 0) return odd(n - 1); return log(n) }
const odd = (n: number): void => { if (n > 0) return even(n - 1) }
const evenN = (n: number): void => { if (n > 0) return oddN(n - 1) }
const oddN = (n: number): void => { if (n > 0) return evenN(n - 1) }
export function equal(): boolean { return log(1) === undefined }
export function orElse(): number { return (log(1) as number | undefined) ?? 3 }
export function named(): boolean { const r = log(1); return r === undefined }
export function typeOf(): string { return typeof log(1) }
export function template(): string { return `${log(1)}` }
export function inList(): boolean { return [log(1)][0] === undefined }
export function inRecord(): boolean { const r = { v: log(1) }; return r.v === undefined }
export function destructured(): number { const [x] = [1].map(log); return x === undefined ? 1 : 2 }
export function toUnknown(): boolean { const u: unknown = log(1); return u === undefined }
export function passedUnknown(): boolean { return eqU(log(1)) }
export function passedVoid(): number { return takesV(log(1)) }
export function local(): boolean { const f = (): void => log(1); return f() === undefined }
export function localNamed(): boolean { const f: Cb = five; return f() === undefined }
export function reassigned(): boolean { let f: Cb = noop; f = five; return f() === undefined }
export function optionalCall(): boolean { const f: Cb | undefined = five; return f?.() === undefined }
export function mutualFirst(): boolean { return even(1) === undefined }
export function mutualSecond(): boolean { return odd(1) === undefined }
export function mapped(): number { return [1].map(log).map(eqU).filter((b) => b).length }
export function filtered(): number { return [1, 2].filter(log).length }
export function someOf(): boolean { return [1, 2].some(log) }
export function everyOf(): boolean { return [1, 2].every(log) }
export function foundAt(): number { return [1, 2].findIndex(log) }
export function included(): boolean { return [1, 2].map(log).includes(undefined) }
export function joined(): string { return [1, 2].map(log).join() }
export function looped(): number { let n = 0; for (const x of [log(1), log(2)]) if (x === undefined) n++; return n }
export function generic(): boolean { return sameT(log(1)) === undefined }
export function genericCall(): boolean { return apply<void>(() => 5) === undefined }
export function asUnknown(): number { const g: () => unknown = log as Cb; return g() === undefined ? 1 : 2 }
export function castUnknown(): number { const g: () => unknown = five as Cb; return g() === undefined ? 1 : 2 }
export function reduced(): boolean { return [1, 2].reduce<void>((_a, x) => log(x), undefined) === undefined }
export async function asynced(): Promise<boolean> { const f: Cb = async () => 5; return f() === undefined }
// what nobody reads, and what is known to be `undefined`
export function dropped(): number { log(1); return 1 }
export function droppedPassed(): number { return run(five) + run(noop) + run(() => 3) + each([1, 2], log) }
export function held(): number { const xs = [1, 2].map(log); const r = log(1); return xs.length + [r].length }
export function chosen(): number { const xs = [1]; xs.length > 0 ? noop() : log(1); return 1 }
export function known(): boolean { return noop() === undefined }
export function knownText(): string { return `${noop()}` }
export function knownMutual(): boolean { return evenN(3) === undefined }
export function knownLocal(): boolean { const f = (): void => { log(1) }; return f() === undefined }
// a constant that says a wider result, or more parameters, than its function has
type Maybe = (n: number) => number | undefined
type Two = (a: number, b: number) => number
const plain: Maybe = (n): number => n
const one: Two = (a) => a + 1
const three: (xs: readonly number[]) => number = () => 3
const mixed: (n: number) => number | string = (n): number => n
const takesTwo = (f: Two): number => f(5, 6)
const takesMaybe = (f: Maybe): number => f(1) ?? 5
export function wider(): number { return (plain(3) ?? 7) + takesMaybe(plain) + (plain(1) === undefined ? 1 : 2) }
export function widerKind(): string { return typeof mixed(1) }
export function fewer(): number { return one(1, 2) + takesTwo(one) + three([1]) }
// found in review: a promise is no `undefined`
const later: Cb = async () => {}
export function asyncNothing(): boolean { return later() === undefined }
export function asyncNothingPassed(): boolean { const g: () => unknown = later; return eqU(g()) }
// a constant whose type says something else where its function gives, or takes, a `void`
interface Holds { readonly v: void; readonly n: number }
interface HoldsAny { readonly v: unknown; readonly n: number }
const lied: () => unknown = (): void => log(1)
const liedRecord: () => HoldsAny = (): Holds => ({ v: log(1), n: 1 })
const liedList: () => readonly unknown[] = (): void[] => [log(1)]
const liedInner: () => () => unknown = () => (): void => log(1)
const liedGiven: () => () => unknown = (): Cb => five
const takesAny: (x: void) => boolean = (x: unknown) => x === undefined
const takesAnyList: (xs: readonly void[]) => boolean = (xs: readonly unknown[]) => xs[0] === undefined
const applyAny = (f: () => unknown): boolean => f() === undefined
const applyVoid = (f: (x: void) => boolean): boolean => f(log(1))
export function constantUnknown(): boolean { return lied() === undefined }
export function constantNamed(): boolean { const g = lied; return g() === undefined }
export function constantPassed(): boolean { return applyAny(lied) }
export function constantRecord(): boolean { return liedRecord().v === undefined }
export function constantList(): boolean { return liedList()[0] === undefined }
export function constantInner(): boolean { const g = liedInner(); return g() === undefined }
export function constantGiven(): boolean { const g = liedGiven(); return g() === undefined }
export function constantTakes(): boolean { return applyVoid(takesAny) }
export function constantTakesList(): boolean { return takesAnyList([log(1)]) }
const asyncMaybe: Cb | undefined = async () => {}
export function asyncOptional(): boolean { return asyncMaybe?.() === undefined }
// a claim that a `void` is `undefined`
const isUndef = (_x: void): _x is undefined => true
const isUndefField = (_h: Holds): _h is Holds & { readonly v: undefined } => true
const isUndefPlain = (_h: Holds): _h is { readonly v: undefined; readonly n: number } => true
const isUndefList = (_xs: readonly void[]): _xs is readonly undefined[] => true
const givesUndef = (_f: (n: number) => void): _f is (n: number) => undefined => true
const givesUndefNone = (_f: Cb): _f is () => undefined => true
function assertsUndef(_x: void): asserts _x is undefined {}
export function claimedLocal(): boolean { const r = log(1); return isUndef(r) ? r === undefined : false }
export function claimedText(): string { const r = log(1); return isUndef(r) ? `${r}` : "no" }
export function claimedPassed(): boolean { const r = log(1); return isUndef(r) ? eqU(r) : false }
export function claimedAsserted(): boolean { const r = log(1); assertsUndef(r); return r === undefined }
export function claimedField(): boolean { const h: Holds = { v: log(1), n: 1 }; return isUndefField(h) ? h.v === undefined : false }
export function claimedWhole(): boolean { const h: Holds = { v: log(1), n: 1 }; if (isUndefPlain(h)) { const g: HoldsAny = h; return g.v === undefined } return false }
export function claimedList(): boolean { const xs = [log(1)]; return isUndefList(xs) ? xs[0] === undefined : false }
export function claimedFunction(): boolean { const f: (n: number) => void = log; return givesUndef(f) ? f(1) === undefined : false }
export function claimedCallback(): boolean { const f: Cb = five; return givesUndefNone(f) ? f() === undefined : false }
// both arms of a function that is chosen, and a tuple taken as a list
export function chosenFunction(): boolean { const b = [1].length > 1; const f = b ? noop : (): void => log(1); return f() === undefined }
export function tupleUnknown(): boolean { const t: readonly [void, void] = [log(1), log(2)]; const u: readonly unknown[] = t; return u[0] === undefined }
