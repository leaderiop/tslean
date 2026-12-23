// T-P6-94: `JSON.stringify(v)` answers `undefined`, not a string, for `undefined`, a function and a symbol, for a value
// whose `toJSON` answers one of these, and for a replacer that does (ECMA-262 §25.5.2.2). Each `absent*` export and the
// three of the finding (`h`, `n`, `len`) answers `undefined` for some argument and is refused; each `text*` export always
// answers a string and stays the form or the opaque external.

import { Option } from "effect"
import { makeRemote } from "./hidden.ts"

export type MaybeNumber = number | undefined
export type Kind = "a" | "b"
export interface Point {
  readonly x: number
}
/** An instance serializes as what its `toJSON` answers. */
export class Hidden {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  toJSON(): undefined {
    return undefined
  }
}
export class Plain {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
}

// The finding.
export function h(v?: number): boolean {
  return JSON.stringify(v) === undefined
}
export function n(v?: number): string {
  return typeof JSON.stringify(v)
}
export function len(v?: number): number {
  return JSON.stringify(v).length
}

// `undefined` itself, and the result of a `void` function.
export const absentLiteral = (): string => JSON.stringify(undefined)
export const absentParam = (v: undefined): string => JSON.stringify(v)
export const absentVoid = (f: () => void): string => JSON.stringify(f())
// An option whose absent value is `undefined`, alone or with `null`, by an alias, a condition, a field, an optional chain,
// and a type parameter.
export const absentAlias = (v: MaybeNumber): string => JSON.stringify(v)
export const absentBoth = (v: number | null | undefined): string => JSON.stringify(v)
export const absentCondition = (b: boolean): string => JSON.stringify(b ? 1 : undefined)
export const absentField = (p: { readonly a?: number }): string => JSON.stringify(p.a)
export const absentChain = (p?: Point): string => JSON.stringify(p?.x)
export const absentRecord = (b: boolean): string => {
  const p: Point | undefined = b ? { x: 1 } : undefined
  return JSON.stringify(p)
}
export const absentIndex = (xs: readonly number[]): string => JSON.stringify(xs[0])
const generic = <T>(v: T): string => JSON.stringify(v)
export const absentGeneric = (v: MaybeNumber): string => generic<MaybeNumber>(v)
// A union with such a member.
export const absentUnion = (v: number | string | undefined): string => JSON.stringify(v)
export const absentEnum = (v?: Kind): string => JSON.stringify(v)
// A function, and a symbol.
export const absentFunction = (f: () => number): string => JSON.stringify(f)
export const absentMaybeFunction = (f: (() => number) | null): string => JSON.stringify(f)
export const absentFunctionMember = (f: number | (() => number)): string => JSON.stringify(f)
export const absentSymbol = (s: symbol): string => JSON.stringify(s)
// A value that has a `toJSON`: a class instance (its record does not hold the method), of this module or another, and a
// record (not exact).
export const absentInstance = (k: number): string => JSON.stringify(new Hidden(k))
export const absentInstanceLocal = (k: number): string => {
  const hidden = new Hidden(k)
  return JSON.stringify(hidden, null, 2)
}
export const absentInstanceRemote = (k: number): string => JSON.stringify(makeRemote(k))
export const absentToJson = (): string => JSON.stringify({ toJSON: (): undefined => undefined })
// A type the model does not hold.
export const absentUnknown = (v: unknown): string => JSON.stringify(v)
export const absentAny = (v: any): string => JSON.stringify(v)
export const libraryValue = (): string => JSON.stringify(new Date(0))
export const libraryOption = (v: Option.Option<number>): string => JSON.stringify(v)
export const absentParsed = (s: string): string => JSON.stringify(JSON.parse(s))
// A replacer or an indent changes nothing for the first argument, however the call is spelled.
export const absentIndent = (v?: number): string => JSON.stringify(v, null, 2)
export const absentReplacer = (v?: number): string => JSON.stringify(v, () => 1)
export const absentOptionalCall = (v?: number): string => JSON.stringify?.(v)
export const absentGlobalThis = (v?: number): string => globalThis.JSON.stringify(v)
// A replacer function answers for the whole value too.
export const replacerUndefined = (k: number): string => JSON.stringify(k, () => undefined)
export const replacerMaybe = (k: number): string =>
  JSON.stringify([k], (key: string, x: number): number | undefined => (key === "" ? undefined : x))
export const replacerVoid = (k: number, r: () => void): string => JSON.stringify([k], r)
export const replacerFunction = (k: number): string => JSON.stringify(k, () => () => 1)
export const replacerOptional = (k: number, r?: () => undefined): string => JSON.stringify([k], r)
export const replacerUnknown = (k: number, r: (key: string) => unknown): string => JSON.stringify(k, r)

// Always a string.
export const textElement = (v?: number): string => JSON.stringify([v])
export const textField = (v?: number): string => JSON.stringify({ a: v })
export const textNarrowed = (v?: number): string => (v === undefined ? "" : JSON.stringify(v))
export const textNullable = (v: number | null): string => JSON.stringify(v)
export const textData = (k: number): string => JSON.stringify({ toJSON: k })
export const textIndent = (v?: number): string => JSON.stringify([v], null, 2)
export const textNullableIndent = (v: number | null): string => JSON.stringify(v, null, 2)
export const textPlain = (k: number): string => JSON.stringify(new Plain(k))
export const textUnion = (b: boolean): string => {
  const v: number | string = b ? 1 : "a"
  return JSON.stringify(v)
}
export const textKeys = (k: number): string => JSON.stringify({ a: k }, ["a"])
export const textMaybeKeys = (k: number, keys: string[] | null): string => JSON.stringify([k], keys)
export const textReplacer = (k: number): string => JSON.stringify(k, () => 1)
export const textReplacerNull = (k: number): string => JSON.stringify(k, (): number | null => null)
