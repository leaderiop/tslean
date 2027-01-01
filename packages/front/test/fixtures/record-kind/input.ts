/** T-P6-843: what kind of value has the type. `assumed…` has an entry at the question, `refused…` is refused, and `known…` needs neither. The test
 * calls each in Node with a value that TypeScript takes without a cast. */
export interface HasId { readonly id: number }
export interface Sized { readonly length: number }
export interface Named { readonly name: string }
export interface Fixed { toFixed(digits?: number): string }
export interface Maybe { readonly id?: number }
export type Dict = { readonly [key: string]: number }
export type Shape = { readonly _tag: "A"; readonly n: number } | { readonly _tag: "B"; readonly s: string }
export class Point {
  readonly x: number
  constructor(x: number) { this.x = x }
  twice(): number { return this.x * 2 }
}

export const assumedKindOfRecord = (o: HasId): string => typeof o
export const assumedListOfRecord = (o: HasId): boolean => Array.isArray(o)
export const assumedKindOfShape = (o: Shape): string => typeof o
export const assumedListOfShape = (o: Shape): boolean => Array.isArray(o)
export const assumedKindOfClass = (o: Point): string => typeof o
export const assumedListOfClass = (o: Point): boolean => Array.isArray(o)
export const assumedKindOfDict = (o: Dict): string => typeof o
export const assumedListOfDict = (o: Dict): boolean => Array.isArray(o)
export const assumedKindOfTuple = (o: readonly [number, number]): string => typeof o
export const assumedListOfTuple = (o: readonly [number, number]): boolean => Array.isArray(o)
export const assumedKindOfList = (o: readonly number[]): string => typeof o
export const assumedListOfList = (o: readonly number[]): boolean => Array.isArray(o)
export const assumedKindOfMap = (o: ReadonlyMap<string, number>): string => typeof o
export const assumedKindOfSet = (o: ReadonlySet<number>): string => typeof o
export const assumedFlat = (o: HasId): number => [o].flat().length
export const assumedFlatOfDict = (o: Dict): number => [o].flat().length

export const assumedAbsent = (o: HasId | undefined): string => typeof o
export const assumedNull = (o: HasId | null): boolean => Array.isArray(o)
export const assumedSwitch = (o: HasId): number => {
  switch (typeof o) {
    case "object": return 1
    default: return 2
  }
}
export const assumedNarrowed = (o: HasId): number => {
  if (Array.isArray(o)) return 1
  return 2
}
export const assumedCompared = (o: HasId): boolean => typeof o === "function"
export const assumedCallback = (os: readonly HasId[]): boolean => os.some((o) => typeof o === "function")
export const assumedClosure = (o: HasId): (() => boolean) => () => Array.isArray(o)
export const assumedField = (o: { readonly of: HasId }): boolean => Array.isArray(o.of)
export const assumedElement = (os: readonly HasId[]): string => typeof os[0]
export const assumedTextOrRecord = (o: string | HasId): boolean => Array.isArray(o)
const kindOfAny = <T>(o: T): string => typeof o
export const assumedGeneric = (o: HasId): string => kindOfAny<HasId>(o)
export const assumedTruth = (o: Maybe): number => (o ? 1 : 2)

export const refusedKindOfObject = (o: object): string => typeof o
export const refusedListOfObject = (o: object): boolean => Array.isArray(o)
export const refusedKindOfSized = (o: Sized): string => typeof o
export const refusedListOfSized = (o: Sized): boolean => Array.isArray(o)
export const refusedKindOfNamed = (o: Named): string => typeof o
export const refusedKindOfFixed = (o: Fixed): string => typeof o
export const refusedTruth = (o: Sized): number => (o ? 1 : 2)
export const refusedTruthOfFixed = (o: Fixed): number => (o ? 1 : 2)
export const refusedNot = (o: Sized): boolean => !o
export const refusedIf = (o: Sized): number => {
  if (o) return 1
  return 2
}
export const refusedAnd = (o: Sized, b: boolean): number => (o && b ? 1 : 2)
export const refusedRight = (b: boolean, o: Sized): number => (b && o ? 1 : 2)
export const refusedOr = (o: Sized | undefined, or: Sized): number => (o || or).length
export const refusedWhile = (o: Sized): number => {
  let n = 0
  while (o && n < 1) n += 1
  return n
}
export const refusedFor = (o: Sized): number => {
  let n = 0
  for (; o; ) {
    n += 1
    if (n > 0) return n
  }
  return n
}
export const refusedSpread = (o: Sized, d: HasId): HasId => ({ ...d, ...(o ? { id: 1 } : {}) })
export const refusedTextOrSized = (o: number | { readonly length: number }): string => typeof o

export const knownFunction = (f: () => number): string => typeof f
export const knownNil = (o: HasId | undefined): boolean => o === undefined
export const knownDefault = (o: Sized | undefined): number => o?.length ?? 7
export const knownTruth = (o: HasId | undefined): number => (o ? 1 : 2)
export const knownTruthOfNamed = (o: Named): number => (o ? 1 : 2)
export const knownText = (o: string): string => typeof o
export const knownLiteral = (): boolean => {
  const o: HasId = { id: 1 }
  return Array.isArray(o)
}
export const knownObject = (): string => {
  const o: object = { id: 1 }
  return typeof o
}
export const knownDict = (): boolean => {
  const o: Dict = { a: 1 }
  return Array.isArray(o)
}
const made = (): HasId => ({ id: 1 })
export const knownResult = (): string => typeof made()
export const knownFlat = (ns: readonly number[]): number => ns.map((n) => [n, n]).flat().length
const pairOf = (n: number): readonly number[] => [n, ...[n]]
export const knownFlatOfCalls = (ns: readonly number[]): number => ns.map((n) => pairOf(n)).flat().length
export const knownFlatOfLiteral = (n: number): number => [[n], ...[[n, n]]].flat().length

// A value that becomes an `unknown`: the model makes the `unknown` by the type.
const isList = (v: unknown): boolean => Array.isArray(v)
const kindOf = (v: unknown): string => typeof v
const isHeldList = (h: { readonly v: unknown }): boolean => Array.isArray(h.v)
export const assumedGivenDict = (o: Dict): boolean => isList(o)
export const assumedGivenList = (o: readonly number[]): string => kindOf(o)
export const assumedGivenAbsent = (o: Dict | undefined): boolean => isList(o)
export const assumedGivenInside = (o: Dict): boolean => isHeldList({ v: o })
export const assumedGivenItem = (os: readonly Dict[]): boolean => os.some(isList)
export const assumedGivenBack = (o: Dict): unknown => o
export const assumedGivenDeep = (os: readonly Dict[]): boolean => {
  const all: readonly unknown[] = os
  return all.some((v) => Array.isArray(v))
}
export const assumedGivenRows = (os: readonly Dict[]): boolean => isList(os.map((o) => [o]))
export const knownGivenLiteral = (n: number): boolean => isList([n])
export const knownGivenMapped = (ns: readonly number[]): boolean => isList(ns.map((n) => n + 1))
export const knownGivenSplit = (s: string): boolean => isList(s.split(","))
export const knownGivenDict = (v: unknown): boolean => isList({ a: v })
export const knownGivenNull = (v: unknown): boolean => isList({ a: null, b: v })
export const knownGivenText = (s: string): boolean => isList(s)
export const knownGivenUnknown = (v: unknown): boolean => isList(v)
export const knownGivenRows = (ns: readonly number[]): boolean => isList(ns.map((n) => [n]))

// Which values a name holds.
export const assumedOneWay = (b: boolean, o: HasId): string => {
  const q: HasId = b ? { id: 1 } : o
  return typeof q
}
export const assumedWritten = (os: readonly HasId[]): string => {
  let q: HasId = { id: 1 }
  for (const o of os) q = o
  return typeof q
}
export const assumedSelf = (o: HasId, n: number): string => {
  let q: HasId = o
  for (let i = 0; i < n; i++) q = q
  return typeof q
}
export const knownBothWays = (b: boolean): string => {
  const q: HasId = b ? { id: 1 } : { id: 2 }
  const r = q
  return typeof r
}
export const knownSorted = (ns: readonly number[]): string => typeof [...ns].sort((a, b) => a - b)
export const knownCopy = (o: HasId): string => {
  const q: HasId = { ...o }
  return typeof q
}
