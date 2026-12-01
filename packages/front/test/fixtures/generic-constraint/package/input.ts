// One function per call, so a refused call refuses only its own function (T-FLOW-22): a package callee whose parameter is a constrained type parameter.
import * as s from "tsl-shapes"

type Len = { readonly length: number }
type Xss = ReadonlyArray<ReadonlyArray<number>>

export const iterArrays = (xss: Xss): void => s.iterArrays(xss)
export const iterLens = (ls: ReadonlyArray<Len>): void => s.iterLens(ls)
export const iterTupleArray = (t: readonly [Len, ReadonlyArray<number>]): void => s.iterTupleArray(t)
export const iterTupleLens = (t: readonly [Len, Len]): void => s.iterTupleLens(t)
export const boundArray = (xs: ReadonlyArray<number>): void => s.boundArray(xs)
export const boundString = (str: string): void => s.boundString(str)
export const boundLen = (l: Len): void => s.boundLen(l)
export const chainedArrays = (xss: Xss): void => s.chainedArrays(xss)
export const chainedLens = (ls: ReadonlyArray<Len>): void => s.chainedLens(ls)
export const freeArrays = (xss: Xss): void => s.freeArrays(xss)
export const secondArrays = (xss: Xss): void => s.secondArrays(1, xss)
export const secondFree = (xss: Xss, ls: ReadonlyArray<Len>): void => s.secondFree(xss, ls)
export const manyArrays = (xss: Xss): void => s.manyArrays(xss, xss)
export const manyLens = (ls: ReadonlyArray<Len>): void => s.manyLens(ls, ls)
export const circularArray = (xss: Xss): void => s.circularArray(xss)
export const explicitEmpty = (xs: ReadonlyArray<number>): number => s.explicitEmpty<Len>(xs).length
export const explicitUnknown = (xs: ReadonlyArray<number>): number => s.explicitUnknown<Len>(xs).length
export const nestedArrays = (xss: Xss): void => s.nestedArrays(xss)
export const nestedLens = (ls: ReadonlyArray<Len>): void => s.nestedLens(ls)
export const nestedBoxArray = (b: { readonly value: ReadonlyArray<number> }): void => s.nestedBoxArray(b)
export const nestedBoxLen = (b: { readonly value: Len }): void => s.nestedBoxLen(b)
export const nestedMakerArray = (xs: ReadonlyArray<number>): void => s.nestedMakerArray(() => xs)
export const nestedVisitorLens = (ls: ReadonlyArray<Len>): void => s.nestedVisitorLens(ls, (l: Len) => l.length)
export const eitherArray = (xs: ReadonlyArray<number>, l: Len): void => s.eitherArray(xs, xs, l)
export const eitherLen = (l: Len): void => s.eitherLen(l, l, l)
export const nestedCircular = (xss: Xss): void => s.nestedCircular(xss)
export const nestedMapArrays = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => s.nestedMapArrays(m)
export const nestedMapLens = (m: ReadonlyMap<string, Len>): void => s.nestedMapLens(m)
export const nestedIndexArrays = (x: { readonly [k: string]: ReadonlyArray<number> }): void => s.nestedIndexArrays(x)
export const nestedIndexLens = (x: { readonly [k: string]: Len }): void => s.nestedIndexLens(x)
// T-FLOW-33: a callback the detached mapper does not map, related by its checker type (refused where the callee passes arrays as `Len`s).
export const visitsArrayRecord = (): void => s.visitsArrayRecord((r: Readonly<Record<string, Len>>) => (r === undefined ? 0 : 1))
export const visitsLenRecord = (): void => s.visitsLenRecord((r: Readonly<Record<string, Len>>) => (r === undefined ? 0 : 1))
export const visitsArrayRecordOrNone = (): void => s.visitsArrayRecordOrNone((r: Readonly<Record<string, Len>> | undefined) => (r === undefined ? 0 : 1))
export const visitsLenRecordOrNone = (): void => s.visitsLenRecordOrNone((r: Readonly<Record<string, Len>> | undefined) => (r === undefined ? 0 : 1))
export const visitsArrayRecordPair = (): void => s.visitsArrayRecordPair((p: readonly [Readonly<Record<string, Len>>, number]) => p[1])
export const visitsLenRecordPair = (): void => s.visitsLenRecordPair((p: readonly [Readonly<Record<string, Len>>, number]) => p[1])
export const visitsArrayRecordList = (): void => s.visitsArrayRecordList((rs: ReadonlyArray<Readonly<Record<string, Len>>>) => rs.length)
export const visitsLenRecordList = (): void => s.visitsLenRecordList((rs: ReadonlyArray<Readonly<Record<string, Len>>>) => rs.length)
// T-FLOW-33 review F1: the callback's parameter has a property beside its string index (refused where the callee passes arrays).
export const visitsArrayRecordAtProperty = (): void => s.visitsArrayRecordAtProperty((r: { readonly a?: Len; readonly [k: string]: unknown }) => (r.a === undefined ? 0 : 1))
export const visitsLenRecordAtProperty = (): void => s.visitsLenRecordAtProperty((r: { readonly a?: Len; readonly [k: string]: unknown }) => (r.a === undefined ? 0 : 1))
// T-FLOW-36 (C01.30): a mapped record argument against a property beside an `unknown` string index (refused where `a` is an array).
export const optLenIdxLiteral = (): void => s.optLenIdxLiteral({ a: [1, 2] })
export const optLenIdxRecord = (o: { readonly a: ReadonlyArray<number> }): void => s.optLenIdxRecord(o)
export const optLenIdxLen = (): void => s.optLenIdxLen({ a: { length: 2 } })
