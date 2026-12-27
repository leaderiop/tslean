import { Effect } from "effect"
/** T-P6-262: each exported function uses what a function of the module is, or gives, as only a type says it is: the model has no value for
 * it, and it is refused where it is used. The ones whose name starts with `kept` are emitted
 * beside them, and Lean elaborates them. */
interface B { readonly v: number }
interface Opt { readonly v: number; readonly z?: number }
type Num = (n: number) => number
export function kept(n: number): number { log(n); return n }
// The function gives a value where the type of the constant says `void`: it is no `undefined`, and no one may read it.
const log: (n: number) => void = (n) => n + 1
export function voidNamed(n: number): boolean { const x = log(n); return x === undefined }
export function keptReturned(n: number): void { return log(n) }
export function keptArrow(n: number): void { const g = (): void => log(n); g() }
const takesVoid = (f: (n: number) => void): number => { f(1); return 1 }
export function keptPassed(): number { return takesVoid(log) }
// A field the function does not say its record has: it may be there.
const wide: Opt = { v: 1, z: 5 }
const narrow: B = wide
const makes: (n: number) => Opt = (n): B => (n > 1 ? narrow : { v: n })
const isOpt = (f: (n: number) => B): f is (n: number) => B & { readonly y: number } => true
const makesB = (n: number): B => ({ v: n })
const readsOpt = (o: Opt): number => o.z ?? 0
const takesMakes = (f: (n: number) => Opt): number => f(1).z ?? 0
export function fieldRead(n: number): number { return makes(n).z ?? 0 }
export function fieldPassed(n: number): number { return readsOpt(makes(n)) }
export function functionPassed(): number { return takesMakes(makes) }
export function claimedField(n: number): number { return isOpt(makesB) ? makesB(n).y : 0 }
interface A { readonly _tag: "A"; readonly v: number }
type Extended = { readonly _tag: "A"; readonly v: number; readonly y?: number } | { readonly _tag: "Z"; readonly w: number }
const extended: (n: number) => Extended = (n): A => ({ _tag: "A", v: n })
export function variantField(n: number): number { const x = extended(n); return x._tag === "A" ? (x.y ?? 0) : 1 }
const reads: (o: B) => number = (o: Opt) => o.z ?? 0
const givesNarrow = (f: (o: B) => number): number => f(narrow)
export function parameterField(): number { return givesNarrow(reads) }
// The claimed function itself, passed on or named.
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const isNum = (f: (n: number) => number | undefined): f is Num => true
const takesNum = (f: Num): number => f(1)
export function claimedPassed(): number { return isNum(numOf) ? takesNum(numOf) : 0 }
export function claimedNamed(n: number): number { if (isNum(numOf)) { const g = numOf; return g(n) } return 0 }
// A parameter claimed to take more than it does.
const isTaking = (f: Num): f is (n: number | undefined) => number => true
const plus = (n: number): number => n + 1
export function claimedParameter(): number { return isTaking(plus) ? plus(undefined) : 0 }
// A false claim, found while the module is made.
export const liedConstant: number = isNum(numOf) ? 1 + numOf(1) : 0
// In a computation, in an async function, and with a clock.
type Two = (a: number, b: number) => number
const one: Two = (a) => a + 1
const effectOf: (n: number, m: number) => Effect.Effect<number | undefined> = (n): Effect.Effect<number> => Effect.succeed(n)
const awaited: (n: number, m: number) => Promise<number> = async (n) => n
const now: (n: number) => number | undefined = (): number => Date.now()
export const keptClaimedEffect = (n: number) => Effect.gen(function* () { const x = yield* Effect.succeed(n); return isNum(numOf) ? numOf(x) + 1 : 0 })
export const keptEffect = (n: number) => Effect.gen(function* () { const x = yield* effectOf(n, 1); return one(x ?? 3, 2) })
export const keptMapped = (n: number) => Effect.map(Effect.succeed(n), (x) => one(x, 2))
export async function keptAsync(n: number): Promise<number> { return await awaited(n, 2) }
export function keptClock(): boolean { return now(1) === undefined }
