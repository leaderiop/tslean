// T-CHK-04: declarations whose refusal (or recorded capture) rests on a checker
// answer that a contained native panic would turn into "nothing there".
export interface O { readonly a?: number | undefined; readonly c: number }
export interface P { readonly a?: number; readonly c: number }
export type MaybeU = number | undefined
export interface Q { readonly a?: MaybeU; readonly c: number }

// A late write to a captured `let` (TSL-E302) and a capture the lambda records.
export const lateCapture = (): number => { let n = 0; const g = () => n; n = 5; return g() }
export const lateCaptureMap = (xs: ReadonlyArray<number>): ReadonlyArray<number> => { let n = 0; const r = xs.map((x) => x + n); n = 1; return r }

// A merge whose earlier source holds an optional key that may be an explicit undefined (TSL-E216).
export const mergeOpt = (o: O, p: P): { readonly a?: number | undefined; readonly c: number } => ({ ...o, ...p })
export const mergeOptAlias = (o: Q, p: P): { readonly a?: MaybeU; readonly c: number } => ({ ...p, ...o })
export const mergeOk = (o: P): { readonly a?: number; readonly c: number } => ({ ...o, c: 1 })

// A callback with a rest parameter is one flagged list parameter (T-CHK-25); a call of a rest signature packs its arguments (lowerRestArguments).
export function restSumP(...xs: number[]): number { return xs.length }
export const callRestP = (): number => restSumP(1, 2)
export const mapRest = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((...a: number[]) => 1)
export const mapOk = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((x: number) => x + 1)

// A library call whose argument flows into a record parameter (TSL-E305, call-flows.ts).
export interface Len { readonly length: number }
export const arrayOf = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Array.of<Len>(xs)
export const fromCallback = (xss: ReadonlyArray<ReadonlyArray<number>>): number => Array.from(xss, (l: Len) => ({ ...l })).length
export const replaceCallback = (s: string): string => s.replace("a", (m: Len) => `${({ ...m }).length}`)
export const fill = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => [{ length: 1 }].fill(xs)
export const mapSet = (xs: ReadonlyArray<number>): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", xs)
export const fromString = (s: string): ReadonlyArray<Len> => Array.from<Len>(s)
export const mapFromMap = (m: ReadonlyMap<string, ReadonlyArray<number>>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
// T-BLT-08: `new Map(entries)` over an array of [K, V] tuples: the entries argument relates to a tuple element (`tupleElements` of the argument).
export const mapFromEntries = (xs: ReadonlyArray<readonly [string, number]>): ReadonlyMap<string, number> => new Map<string, number>(xs)
export const values = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Object.values<Len>({ field: xs })
export const unionParam = (xs: ReadonlyArray<number>): ReadonlyArray<Len | string> => Array.of<Len | string>(xs)

// The same merges with both sources declared exact (`//@ exact`), so the exactness pass does not refuse them first and the
// merge check (TSL-E216) alone decides.
//@ exact o
//@ exact p
export const mergeOptExact = (o: O, p: P): { readonly a?: number | undefined; readonly c: number } => ({ ...o, ...p })
//@ exact o
//@ exact p
export const mergeOptAliasExact = (o: Q, p: P): { readonly a?: MaybeU; readonly c: number } => ({ ...p, ...o })
//@ exact o
//@ exact p
export const mergeOkExact = (o: P, p: P): { readonly a?: number; readonly c: number } => ({ ...o, ...p })

// An object literal that is the declared record (the contextual type names it).
export const lit = (): P => ({ a: 1, c: 2 })

// A callback whose result flows into a record result type (the signature's return type decides).
export const fromCallbackResult = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Array.from<number, Len>(xs, (x: number) => [x])

// T-CHK-17: an external whose signature ends in a rest parameter reaches the rest-position reads of `externalParameters`.
export const rawJoin = (t: { readonly raw: ReadonlyArray<string> }): string => String.raw(t, 1, 2)

// T-FLOW-17: a built-in method read as a value is refused (the symbol's kind is a certain read); a panic on it refuses the declaration too.
export const detachedMethod = (xs: ReadonlyArray<number>): number => {
  const p = xs.indexOf
  return p(1)
}

// T-P6-301: a library call whose declared types are only a claim: the reads that judge the claim, on a claim that is kept and on one
// that is not.
export interface Sized { readonly length: number; readonly a?: number }
export const valuesOfLength = (): ReadonlyArray<string> => Object.values<string>({ length: 1, 0: "a" })
export const valuesOfAbsent = (): ReadonlyArray<number> => {
  const o: Sized = { length: 1 }
  return Object.values<number>(o)
}
export const entriesOfLength = (): number => Object.entries<string>({ length: 1, 0: "a" }).length
export const flatOnce = (xs: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<number> => xs.flat()
export const flatLeftOut = (xs: Array<Array<Array<number>>>): ReadonlyArray<number> => xs.flat<Array<Array<Array<number>>>, 2>()
