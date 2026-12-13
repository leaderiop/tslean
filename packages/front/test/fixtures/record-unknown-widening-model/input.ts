// T-P2-25: a checker-typed `Record<string, V>` (a field, a parameter, a result; `Readonly<…>` of one) maps to the same
// TSIR `map` as its alias declaration, for every mappable `V`; over `unknown` it is the carrier's passthrough, refused
// TSL-E101 by the `unknown` model (T-P0-45: only an inspected `unknown` is admitted; passthrough is T-P0-46's).

export interface Point {
  readonly x: number
  readonly y: number
}

export type Lookup = Record<string, number>

export interface Bags {
  readonly counts: Record<string, number>
  readonly names: Readonly<Record<string, string>>
  readonly flags: Record<string, boolean>
  readonly lists: Record<string, readonly number[]>
  readonly points: Readonly<Record<string, Point>>
  readonly nested: Record<string, Record<string, boolean>>
  readonly lookup: Lookup
}

export const namesOf = (bags: Bags): Readonly<Record<string, string>> => bags.names

export const sameLookup = (m: Readonly<Record<string, number>>): Record<string, number> => m

// `Record<number, V>` is a numeric index signature: TSL-E104, no longer the unresolved-mapped-type TSL-E106.
export interface ByIndex {
  readonly byIndex: Record<number, string>
}

// The open bag of `fixtures/apps/record-unknown-widening.ts`, the same four declarations.
export type Resource = Readonly<Record<string, unknown>>

export interface Stamped {
  readonly id: string
  readonly attributes: Readonly<Record<string, unknown>>
}

export const stamp = (id: string, attributes: Readonly<Record<string, unknown>>): Stamped => ({ id, attributes })

export const resourceIdentity = (self: Resource): Resource => self

// `Record<never, V>` is a mapped type with no property and no index signature: still the unresolved-mapped-type TSL-E106.
export interface NoKeys {
  readonly none: Record<never, number>
}
