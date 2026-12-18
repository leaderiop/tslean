// T-P6-74: the uses of an `unknown` value these forms and literals still refuse.
import type { Pair } from "./input.ts"

// A list literal of bare `unknown` values (spec 008 TSL-E101: not modelled).
export const listed = (v: unknown): readonly unknown[] => [v]

// A library call that is no passthrough form (`find`) over pairs holding `unknown`.
export const firstPair = (xs: readonly Pair[]): Pair | undefined => xs.find((p) => p[0] === "a")

// A `map` callback that tests an `unknown` value's truthiness.
export const truthyKeys = (v: Record<string, unknown>): readonly string[] => Object.entries(v).map(([k, c]) => (c ? k : ""))

// A `filter` callback that compares an `unknown` value by identity.
export const sameAs = (xs: readonly Pair[], other: unknown): readonly Pair[] => xs.filter((p) => p[1] === other)

// `Object.fromEntries([])` with no context at all (T-P6-46's `noContext` row).
export const bare = (): number => {
  const e = Object.fromEntries([])
  return Object.keys(e).length
}

// An `unknown` value narrowed to `object` in a slot typed `object` (no carrier slot): the narrowed record is no carrier.
export const objectSlot = (k: string, c: unknown): readonly [string, object] | undefined => (typeof c === "object" && c !== null ? [k, c] : undefined)

// A `map` whose result holds `unknown` in a shape that is no passthrough (a set).
export const toSets = (v: Record<string, unknown>): readonly ReadonlySet<unknown>[] => Object.entries(v).map(([, c]) => new Set([c]))

// A spread in a list literal of passthrough tuples copies a list (not admitted).
export const copied = (xs: readonly Pair[]): readonly Pair[] => [...xs]

// `Object.fromEntries([])` whose context takes no `unknown` value (the `{}` of `Object.keys`): no carrier typing.
export const keysOfEmpty = (): number => Object.keys(Object.fromEntries([])).length
