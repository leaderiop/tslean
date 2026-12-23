// T-P5-06: the JSON adapter. Each `ok*` export calls `JSON.stringify` on a value the `JSON.stringify` form admits; each
// `opaque*` export calls it in a shape the form does not model (it stays the opaque external); each `refused*` export is
// refused before the form is chosen.

export interface Point {
  readonly x: number
  readonly y: number
}
export type Label = "low" | "high"

export const okNum = (n: number): string => JSON.stringify(n)
export const okStr = (s: string): string => JSON.stringify(s)
export const okBool = (b: boolean): string => JSON.stringify(b)
export const okLit = (): string => JSON.stringify("a\u0001")
export const okNullable = (n: number | null): string => JSON.stringify(n)
export const okArray = (a: number, b: number): string => JSON.stringify([a, b])
export const okNested = (s: string): string => JSON.stringify([[s], [s, s]])
export const okUndefinedElement = (s: string | undefined): string => JSON.stringify([s])
export const okTuple = (b: boolean, n: number): string => {
  const pair: [boolean, number] = [b, n]
  return JSON.stringify(pair)
}

// T-P5-10: a record is modelled where its runtime key order is known: an object literal (at every nesting level), whose
// keys serialize in spelling order, array index keys first in ascending order.
export const okRecord = (a: number): string => JSON.stringify({ a })
export const okRecordOutOfOrder = (x: number, y: string): string => JSON.stringify({ y, x })
export const okRecordNested = (s: string, n: number): string => JSON.stringify({ name: s, at: { y: n, x: n }, tags: [s] })
export const okRecordArray = (s: string, n: number): string => JSON.stringify([{ b: n, a: s }, { b: 0, a: "" }])
export const okRecordIndexKeys = (n: number): string => JSON.stringify({ b: n, 10: n, 2: n, a: n })
export const okRecordAbsent = (n: number | undefined): string => JSON.stringify({ a: n, b: null })
export const okEnum = (high: boolean): string => {
  const l: Label = high ? "high" : "low"
  return JSON.stringify(l)
}
export const okEnumField = (high: boolean): string => JSON.stringify({ level: high ? "high" : "low" })
export const okEnumArray = (high: boolean): string => {
  const ls: Label[] = [high ? "high" : "low"]
  return JSON.stringify(ls)
}

// A record whose key order the model does not know stays the opaque external.
export const opaqueRecordLocal = (n: number): string => {
  const p = { y: n, x: n }
  return JSON.stringify(p)
}
export const opaqueRecordOrders = (n: number): string => JSON.stringify([{ a: n, b: n }, { b: n, a: n }])
export const refusedRecordFieldLocal = (n: number): string => {
  const p = { y: n, x: n }
  return JSON.stringify({ p })
}
export const opaqueIndent = (n: number): string => JSON.stringify([n], null, 2)
// A top-level value that may be `undefined` has no text: refused, not an external typed `string` (T-P6-94).
export const refusedMaybeUndefined = (s: string | undefined): string => JSON.stringify(s) ?? ""
export const okNarrowedAlias = (): string => {
  const l: Label = "low"
  return JSON.stringify(l)
}

export const refusedParamRecord = (p: Point): string => JSON.stringify(p)
export const refusedMap = (): string => JSON.stringify(new Map<string, number>())
export const refusedParamArray = (xs: readonly number[]): string => JSON.stringify(xs)

// T-P5-09: `JSON.parse(s)`. Its `any` result is typed at the call site: `unknown` where the context takes an `unknown`
// value (each `parse*` export: a verified guard inspects it), the target of the ASSUMED cast `JSON.parse(s) as T` (each
// `cast*` export). Every other position keeps the `any` result (`TSL-E100`).
export interface Tagged {
  readonly name: string
  readonly tags: readonly string[]
  readonly score: number | null
  readonly note?: string
  readonly maybe: boolean | undefined
  readonly inner: Point
}
export interface Nested {
  readonly next: Nested | null
}
const isUnknownNumber = (v: unknown): boolean => typeof v === "number"

export const parseGuarded = (s: string): number => {
  const v: unknown = JSON.parse(s)
  return typeof v === "number" ? v : 0
}
export const parseReturned = (s: string): unknown => JSON.parse(s)
export const parseBlockReturned = (s: string): unknown => {
  return JSON.parse(s)
}
export const parseArgument = (s: string): boolean => isUnknownNumber(JSON.parse(s))
export const parseParenthesized = (s: string): boolean => {
  const v: unknown = (JSON.parse(s))
  return v === null
}
export const castPoint = (s: string): Point => JSON.parse(s) as Point
export const castTagged = (s: string): Tagged => JSON.parse(s) as Tagged
export const castNumbers = (s: string): readonly number[] => JSON.parse(s) as readonly number[]
export const castNullable = (s: string): string | null => JSON.parse(s) as string | null
export const castBool = (s: string): boolean => JSON.parse(s) as boolean
export const castNull = (s: string): null => JSON.parse(s) as null
export const castAngle = (s: string): number => <number>JSON.parse(s)
export const castParenthesized = (s: string): number => (JSON.parse(s)) as number

export const refusedParse = (s: string): number => {
  const v = JSON.parse(s)
  return v
}
export const refusedParseTyped = (s: string): Point => {
  const p: Point = JSON.parse(s)
  return p
}
export const refusedParseReviver = (s: string): unknown => JSON.parse(s, (_k: string, v: unknown): unknown => v)
export const refusedParseCallee = (s: string): unknown => JSON.parse(s)(1)
export const refusedParseAnyArgument = (s: string): string => String(JSON.parse(s))
export const refusedParseAssigned = (s: string): unknown => {
  let v: unknown = null
  v = JSON.parse(s)
  return v
}
export const refusedParseCastSymbol = (s: string): unknown => JSON.parse(s) as symbol
export const refusedParseCastSymbolField = (s: string): unknown => JSON.parse(s) as { readonly a: symbol }
export const refusedParseCastMap = (s: string): Map<string, number> => JSON.parse(s) as Map<string, number>
export const refusedParseCastTuple = (s: string): [number, string] => JSON.parse(s) as [number, string]
export const refusedParseCastLiteral = (s: string): "low" => JSON.parse(s) as "low"
export const refusedParseCastEnum = (s: string): Label => JSON.parse(s) as Label
export const refusedParseCastUnion = (s: string): number | string => JSON.parse(s) as number | string
export const refusedParseCastUndefined = (s: string): number | undefined => JSON.parse(s) as number | undefined
export const refusedParseCastRecursive = (s: string): Nested => JSON.parse(s) as Nested
export const refusedParseCastUnknown = (s: string): number => {
  const v: unknown = JSON.parse(s)
  return v as number
}
export const refusedParseFieldRead = (s: string): unknown => {
  const v: unknown = JSON.parse(s)
  return (v as { readonly x: unknown }).x
}
