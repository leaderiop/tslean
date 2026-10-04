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
export const mergeOk = (o: P, p: P): { readonly a?: number; readonly c: number } => ({ ...o, ...p })

// A callback with a rest parameter is not the facade form (opaque external).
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
export const values = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Object.values<Len>({ field: xs })
export const unionParam = (xs: ReadonlyArray<number>): ReadonlyArray<Len | string> => Array.of<Len | string>(xs)
