/** T-P6-353: another constant reads an optional constant where TypeScript knows that it is there. Its value holds a function, so its
 * initialiser has no place for a step that can fail. */
import { farOff } from "./elsewhere.ts"

type F = (n: number) => number
type Wide = (n: number) => number | string

const five = (n: number): number => n + 5
// The name of the proof that the generated text writes.
const rfl = (n: number): number => n
const arrow: F | undefined = (n) => n + 1
const named: F | undefined = five
const orNull: F | null = five
const either: F | null | undefined = (n) => n + 2
const list: readonly F[] | undefined = [five]
const thrower: F | undefined = (n) => { if (n > 7) throw new Error("large"); return n }

const off: boolean = false
const absent: F | undefined = off ? five : undefined
const nothing: F | undefined = undefined

const optional: F | undefined = arrow
const plain: F = named
const twice: F = optional
const fromNull: F = orNull
const fromEither: F = either
const listed: readonly F[] = [arrow, named, fromNull]
const wholeList: readonly F[] = list
const pair: readonly [F, number] = [arrow, 1]
const record: { readonly f: F } = { f: arrow }
const nested: { readonly fs: readonly F[]; readonly g: { readonly f: F } } = { fs: [arrow], g: { f: named } }
const keyed: ReadonlyMap<string, F> = new Map([["a", arrow]])
const counted: number = [arrow].length
const called: number = [arrow, named].map((f) => f(1)).length
const throwing: F = thrower
const second: F | undefined = optional
const third: F = second
const asserted: F = arrow!
const assertedList: readonly F[] = [arrow!, farOff!]
const farther: F | undefined = farOff
const farField: { readonly f: F } = { f: farOff! }
const wide: Wide = farOff!
const wideCast: Wide = farOff as Wide

const none = (): number => 3
const castWide = five as Wide
const castOptional = five as F | undefined
const castMore = none as F
const castNothing = five as (n: number) => void

const at = (fs: readonly F[], i: number, n: number): number => { const f = fs[i]; return f === undefined ? 0 : f(n) }

export function throughOptional(n: number): number { return optional === undefined ? 0 : optional(n) }
export function throughPlain(n: number): number { return plain(rfl(n)) + twice(n) }
export function throughNull(n: number): number { return fromNull(n) + fromEither(n) }
export function throughList(n: number): number { return at(listed, 0, n) + at(listed, 1, n) + at(listed, 2, n) + at(wholeList, 0, n) }
export function throughPair(n: number): number { const f = pair[0]; return f(n) }
export function throughRecord(n: number): number { const f = record.f; return f(n) }
export function throughNested(n: number): number { const f = nested.g.f; return f(n) + at(nested.fs, 0, n) }
export function throughMap(n: number): number { const f = keyed.get("a"); return f === undefined ? 0 : f(n) }
export function throughNumbers(n: number): number { return counted + called + n }
export function throughThree(n: number): number { return third(n) }
export function throughAssertion(n: number): number { return asserted(n) + at(assertedList, 0, n) + at(assertedList, 1, n) }
export function throughModule(n: number): number { const f = farField.f; return farther === undefined ? 0 : farther(n) + f(n) }
export function throughWide(n: number): number { const v = n > 0 ? wide(n) : wideCast(n); return typeof v === "string" ? 0 : v }
export function throughCast(n: number): number { castNothing(n); const v = castWide(n); return (typeof v === "string" ? 0 : v) + castMore(n) + (castOptional === undefined ? 0 : castOptional(n)) }
export function tested(n: number): number { if (arrow !== undefined) return arrow(1) + n; return 0 }
export function chained(n: number): number { return arrow?.(n) ?? 0 }
export function throughThrower(n: number): number { return n > 7 ? 0 : throwing(n) }
// Not there, and Lean cannot be told that it is.
export function throughAbsent(n: number): number { if (absent === undefined) return n; const f = absent; return f(n) }
export function throughNothing(n: number): number { if (nothing === undefined) return n; const f: F = nothing; return f(n) }
export const inFunction = (n: number): number => [n, 1].map(arrow).length
