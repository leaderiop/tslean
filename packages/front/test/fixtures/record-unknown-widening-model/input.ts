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

// A key that is not `string` maps as the alias spelling maps it, never to a `str` key: `symbol` is TSL-E102 and a string
// mapping TSL-E110, in a field, a parameter and a result, checker-typed or through an alias; a template literal key is
// `str` (T-P0-74), as in the alias declaration. `{ [k: symbol]: V }` is the same index-signature branch.
export type SymbolLookup = Record<symbol, number>
export type UpperLookup = Record<Uppercase<string>, number>
export type PatternLookup = Record<`a${string}`, number>

export interface SymbolKeyed {
  readonly bySymbol: Record<symbol, number>
}

export interface ReadonlySymbolKeyed {
  readonly bySymbol: Readonly<Record<symbol, number>>
}

export interface UpperKeyed {
  readonly byUpper: Record<Uppercase<string>, number>
}

export interface SymbolIndexed {
  readonly bySymbol: { readonly [k: symbol]: number }
}

export const symbolIn = (m: Record<symbol, number>): number => 0

export const symbolOut = (m: Record<string, number>): Record<symbol, number> => m

export const upperIn = (m: Record<Uppercase<string>, number>): number => 0

export const upperOut = (m: Record<string, number>): Record<Uppercase<string>, number> => m

export const symbolAliasIn = (m: SymbolLookup): number => 0

export const symbolIndexIn = (m: { readonly [k: symbol]: number }): number => 0

export interface PatternKeyed {
  readonly byPattern: Record<`a${string}`, number>
  readonly byPatternAlias: PatternLookup
  readonly byPatternIndex: { readonly [k: `a${string}`]: number }
}

export const samePattern = (m: Record<`a${string}`, number>): Record<`a${string}`, number> => m
