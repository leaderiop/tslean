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

export const opaqueRecord = (a: number): string => JSON.stringify({ a })
export const opaqueIndent = (n: number): string => JSON.stringify([n], null, 2)
export const opaqueMaybeUndefined = (s: string | undefined): string => JSON.stringify(s) ?? ""
export const okNarrowedAlias = (): string => {
  const l: Label = "low"
  return JSON.stringify(l)
}

export const refusedParamRecord = (p: Point): string => JSON.stringify(p)
export const refusedMap = (): string => JSON.stringify(new Map<string, number>())
export const refusedParamArray = (xs: readonly number[]): string => JSON.stringify(xs)
export const refusedParse = (s: string): number => {
  const v: unknown = JSON.parse(s)
  return typeof v === "number" ? v : 0
}
export const refusedParseCast = (s: string): Point => JSON.parse(s) as Point
