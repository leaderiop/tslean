// T-P6-74: the uses of an `unknown` value these forms and literals still refuse.
import type { Pair } from "./input.ts"

// A list literal of bare `unknown` values: extracted since T-P6-218.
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

// A spread in a list literal of passthrough tuples copies a list: extracted since T-P6-218.
export const copied = (xs: readonly Pair[]): readonly Pair[] => [...xs]

// `Object.fromEntries([])` whose context takes no `unknown` value (the `{}` of `Object.keys`): no carrier typing.
export const keysOfEmpty = (): number => Object.keys(Object.fromEntries([])).length

// A `filter` whose type predicate narrows an `unknown` element (`filterM` keeps the receiver's elements): refused at the call.
export const onlyStrings = (xs: unknown[]): string[] => xs.filter((x): x is string => typeof x === "string")

// The same with `x is object`.
export const onlyObjects = (xs: unknown[]): object[] => xs.filter((x): x is object => typeof x === "object" && x !== null)

// A predicate narrowing the `unknown` element of a pair.
export const stringPairs = (xs: readonly Pair[]): readonly (readonly [string, string])[] => xs.filter((p): p is readonly [string, string] => typeof p[1] === "string")

// The checker's inferred predicate (no annotation) narrowing `unknown` to `number`.
export const numbersOf = (v: Record<string, unknown>): number[] => Object.entries(v).map(([, c]) => c).filter((c) => typeof c === "number")

// A predicate narrowing a union of records holding `unknown` to one of them.
type Tagged = { readonly tag: "a"; readonly v: unknown }
type Other = { readonly tag: "b"; readonly v: unknown }
export const taggedOnly = (xs: readonly (Tagged | Other)[]): readonly Tagged[] => xs.filter((x): x is Tagged => x.tag === "a")

// A predicate narrowing a list of `unknown` values to a list of strings.
export const emptyLists = (xs: readonly (readonly unknown[])[]): readonly (readonly string[])[] => xs.filter((x): x is readonly string[] => x.length === 0)

// A predicate narrowing an optional pair past its payload (to a pair of strings): neither the element nor its payload.
export const presentStringPairs = (xs: ReadonlyArray<Pair | undefined>): readonly (readonly [string, string])[] =>
  xs.filter((p): p is readonly [string, string] => p !== undefined && typeof p[1] === "string")

// A predicate narrowing the `unknown` values of a record element to strings (same keys, other values).
export const stringRecords = (xs: readonly Record<string, unknown>[]): readonly Record<string, string>[] =>
  xs.filter((r): r is Record<string, string> => r !== undefined)

// A predicate narrowing an optional pair to another optional (an optional pair of strings).
export const optionalStringPairs = (xs: ReadonlyArray<Pair | undefined>): ReadonlyArray<readonly [string, string] | undefined> =>
  xs.filter((p): p is readonly [string, string] | undefined => p === undefined || typeof p[1] === "string")
