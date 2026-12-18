// T-P6-74: `unknown`-valued records through `Object.entries` / `Object.fromEntries`, `map` / `filter` over
// `[string, unknown]` pairs, tuple literals storing an `unknown` value, and `Object.fromEntries([])` in an `unknown` slot.
export type Pair = readonly [string, unknown]

export const entriesOf = (v: Record<string, unknown>) => Object.entries(v)

export const projectedPairs = (v: Record<string, unknown>): ReadonlyArray<Pair | undefined> =>
  Object.entries(v).map(([key, child]): Pair | undefined => (key === "drop" ? undefined : [key, child]))

export const indexedPairs = (v: Record<string, unknown>): ReadonlyArray<Pair> => Object.entries(v).map((kv): Pair => [kv[0], kv[1]])

export const present = (xs: ReadonlyArray<Pair | undefined>): ReadonlyArray<Pair> => xs.filter((e): e is Pair => e !== undefined)

export const fromPairs = (xs: ReadonlyArray<Pair>): Record<string, unknown> => Object.fromEntries(xs)

export const emptyRecord = (): Record<string, unknown> => Object.fromEntries([])

export const pairOf = (k: string, c: unknown): Pair => [k, c]

export const pairOfRecord = (k: string, v: Record<string, unknown>): Pair => [k, v]

export const emptyUnknown = (): unknown => Object.fromEntries([])

export const emptyInPair = (k: string): Pair => [k, Object.fromEntries([])]

export const emptyInOptionalPair = (k: string, star: boolean): Pair | undefined => (star ? [k, Object.fromEntries([])] : undefined)

export const objectInPair = (k: string, c: unknown): Pair | undefined => (typeof c === "object" && c !== null ? [k, c] : undefined)

export const roundTrip = (v: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(v))

export const pairList = (k: string, c: unknown): readonly Pair[] => [[k, c]]

export const nonNullInPair = (k: string, c: unknown): Pair | undefined => (c !== null && c !== undefined ? [k, c] : undefined)

export const strInPair = (k: string, c: unknown): Pair | undefined => (typeof c === "string" ? [k, c] : undefined)

// A call the checker types (`T` given) keeps its own type: the empty object of numbers, widened to the carrier at the return.
export const typedEmpty = (): unknown => Object.fromEntries<number>([])
