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
export const assumedKindOfUnknowns = (o: readonly unknown[]): string => typeof o
export const assumedKindOfMap = (o: ReadonlyMap<string, number>): string => typeof o
export const assumedKindOfSet = (o: ReadonlySet<number>): string => typeof o
export const assumedFlat = (o: HasId): number => [o].flat().length
export const assumedFlatOfSpread = (os: readonly HasId[]): number => [...os].flat().length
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
export const assumedAt = (os: readonly HasId[]): string => typeof os.at(0)
export const assumedTextOrRecord = (o: string | HasId): boolean => Array.isArray(o)
const kindOfAny = <T>(o: T): string => typeof o
export const assumedGeneric = (o: HasId): string => kindOfAny<HasId>(o)
export const assumedTruth = (o: Maybe): number => (o ? 1 : 2)

export class Line {
  readonly length: number
  constructor(length: number) { this.length = length }
  twice(): number { return this.length * 2 }
}
// A text has the one field of the class, and not its method.
export const assumedKindOfLine = (o: Line): string => typeof o
export const assumedFlatOfTuple = (os: readonly [HasId, HasId]): number => os.flat().length
// The `length` of no text has the type 3.
export const assumedKindOfThree = (o: { readonly length: 3 }): string => typeof o

// The left side alone is a caller's.
export const assumedOrOfRecords = (o: Maybe | undefined): number => {
  const own: Maybe = { id: 1 }
  return o || own ? 1 : 2
}
// No list has a `length` that is a text.
export const assumedListOfLetter = (o: { readonly length: "a" }): boolean => Array.isArray(o)
// The `length` of no text may be absent or a text.
export const assumedKindOfLength = (o: { readonly length: string | undefined }): string => typeof o

// `typeof` compared with a text asks for one kind: a function or any other object where it is "object", and no text where it is "number".
export const assumedIsObject = (o: HasId): boolean => typeof o === "object"
export const assumedIsNoObject = (o: Dict): boolean => "object" !== typeof o
export const assumedIsTextOfMaybe = (o: Maybe): boolean => typeof o === "string"
export const assumedListIsFunction = (o: readonly number[]): boolean => typeof o === "function"
export const refusedIsText = (o: Sized): boolean => typeof o === "string"
export const refusedSizedIsObject = (o: Sized): boolean => typeof o === "object"
export const refusedIsFunction = (o: Named): boolean => typeof o === "function"
export const knownIsNumber = (o: number | Sized): number => (typeof o === "number" ? o : o.length)
export const knownIsText = (o: string | HasId): number => (typeof o === "string" ? 0 : o.id)
export const knownIsBoolean = (o: boolean | Named): boolean => typeof o !== "boolean"
export const knownIsUndefined = (o: Sized | undefined): boolean => typeof o === "undefined"
export const knownListIsText = (o: string | readonly string[]): number => (typeof o === "string" ? 0 : o.length)
// Each text is the `string` of the union.
export const knownIsTextOrMaybe = (o: string | Maybe): boolean => typeof o === "string"
export const assumedIsTextOrMaybe = (o: number | Maybe): boolean => typeof o === "string"
export const knownIsNumberOrMaybe = (o: number | Maybe | undefined): boolean => typeof o === "number"
// A symbol has a `description`, which may be `undefined`.
export const refusedKindOfDescribed = (o: { readonly description: string | undefined }): string => typeof o
export const assumedKindOfDescription = (o: { readonly description: string }): string => typeof o
export const assumedKindOfMaybeDescribed = (o: { readonly description?: string }): string => typeof o
export const refusedKindOfMaybeDescribed = (o: { readonly description?: string | undefined }): string => typeof o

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
export const refusedMaybeSized = (o: { readonly length?: number }): string => typeof o
export const refusedSizedOrText = (o: { readonly length: number | string }): string => typeof o
export const refusedSizedAndMore = (o: { readonly length: number; readonly more?: number }): string => typeof o
export const refusedListOfThree = (o: { readonly length: 3 }): boolean => Array.isArray(o)
export const refusedSpreadThen = (o: Sized, b: boolean, d: HasId): HasId => ({ ...d, ...(b ? { ...(o ? { id: 1 } : {}) } : {}) })
export const refusedSpreadElse = (o: Sized, b: boolean, d: HasId): HasId => ({ ...d, ...(b ? {} : { ...(o ? { id: 1 } : {}) }) })
export const refusedSpread = (o: Sized, d: HasId): HasId => ({ ...d, ...(o ? { id: 1 } : {}) })
export const refusedTextOrSized = (o: number | { readonly length: number }): string => typeof o

export const knownFunction = (f: () => number): string => typeof f
export const knownNil = (o: HasId | undefined): boolean => o === undefined
export const knownDefault = (o: Sized | undefined): number => o?.length ?? 7
export const knownTruth = (o: HasId | undefined): number => (o ? 1 : 2)
export const knownTruthOfList = (o: readonly number[] | undefined): number => (o ? 1 : 2)
export const knownNullish = (o: Sized | undefined, or: Sized): number => (o ?? or).length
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
export const knownCast = (): string => typeof ({ id: 1 } as HasId)
export const assumedCast = (o: Shape): string => typeof (o as Extract<Shape, { _tag: "A" }>)
const made = (): HasId => ({ id: 1 })
export const knownResult = (): string => typeof made()
export const knownEitherResult = (b: boolean): string => typeof (b ? made() : ({ id: 2 } as HasId))
const TABLE: Dict = { a: 1 }
export const knownConstant = (): boolean => Array.isArray(TABLE)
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
const isFirstList = (vs: readonly unknown[] | undefined): boolean => vs !== undefined && Array.isArray(vs[0])
export const assumedGivenAbsentList = (os: readonly Dict[] | undefined): boolean => isFirstList(os)
const hasList = (vs: { readonly [key: string]: unknown }): boolean => Object.values(vs).some((v) => Array.isArray(v))
export const assumedGivenDictOfDicts = (o: Dict): boolean => {
  const own: { readonly [key: string]: Dict } = { a: o }
  return hasList(own)
}
export const assumedGivenInside = (o: Dict): boolean => isHeldList({ v: o })
export const assumedGivenItem = (os: readonly Dict[]): boolean => os.some(isList)
export const assumedGivenBack = (o: Dict): unknown => o
export const assumedGivenDeep = (os: readonly Dict[]): boolean => {
  const all: readonly unknown[] = os
  return all.some((v) => Array.isArray(v))
}
export const assumedGivenRows = (os: readonly Dict[]): boolean => isList(os.map((o) => [o]))
export const assumedGivenListOrText = (o: string | readonly string[]): string => kindOf(o)
export const knownGivenFunction = (f: (o: Dict) => number): boolean => isList(f)
// A `Map` has no such conversion, and the translator refuses this one.
export const knownGivenMap = (m: ReadonlyMap<string, number>): boolean => isList(m)
export const knownGivenLiteral = (n: number): boolean => isList([n])
export const knownGivenMapped = (ns: readonly number[]): boolean => isList(ns.map((n) => n + 1))
export const knownGivenAbsentNumbers = (ns: readonly (number | undefined)[]): boolean => isList(ns.map((n) => n))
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
export const knownMerge = (i: number, b: boolean): string => {
  const q: HasId = { id: i, ...(b ? { id: 2 } : {}) }
  return typeof q
}

// A `Date`, which the translator answers for in a union and as an element of a list.
export const assumedKindOfDate = (e: string | Date): string => typeof e
export const assumedObjectOfDate = (e: string | Date): boolean => typeof e === "object"
export const assumedListOfDate = (e: string | Date): boolean => Array.isArray(e)
export const assumedListOfDateAlone = (e: Date): boolean => Array.isArray(e)
export const assumedFlatOfDates = (es: readonly Date[]): number => es.flat().length
export const assumedFlatOfDatesOrTexts = (es: readonly (string | Date)[]): number => es.flat().length
export const knownTextOfDate = (e: string | Date): boolean => typeof e === "string"
export const knownTruthOfDate = (e: Date | undefined): number => (e ? 1 : 2)
export const knownDate = (n: number): boolean => {
  const e: string | Date = new Date(n)
  return Array.isArray(e)
}

// Each way in which a name or an expression gets a value (`GIVES` in the test): one that is not the program's own is enough.
const same = (o: HasId): HasId => o
export const assumedOfSame = (o: HasId): string => {
  const q = same(o)
  return typeof q
}
/** A second name that has its value from the same function. */
export const assumedOfSameAgain = (o: HasId): string => {
  const q = same(o)
  return typeof q
}
const later = async (o: HasId): Promise<HasId> => o
export const assumedAwaited = async (o: HasId): Promise<string> => {
  const q = await later(o)
  return typeof q
}
export const assumedAwaitedHere = async (o: HasId): Promise<string> => typeof (await later(o))
const laterMade = async (n: number): Promise<HasId> => ({ id: n })
export const knownAwaited = async (n: number): Promise<string> => {
  const q = await laterMade(n)
  return typeof q
}
/** A name in a function of a constant. */
export const knownInConstant: readonly boolean[] = [1, 2].map((n) => {
  const q: HasId = { id: n }
  return Array.isArray(q)
})
const held: readonly HasId[] = [{ id: 1 }]
const element = held[0]
/** An element of a list is not followed, in a constant as well. */
export const assumedOfConstant = (): string => typeof element
export const assumedPopped = (os: readonly HasId[]): string => {
  const own = [...os]
  const q = own.pop()
  return typeof q
}
export const assumedParameterWritten = (o: HasId, b: boolean): boolean => {
  if (b) o = { id: 1 }
  return Array.isArray(o)
}
export const assumedLoopWritten = (os: readonly HasId[]): number => {
  let n = 0
  for (let o of os) {
    if (Array.isArray(o)) n += 1
    o = { id: 1 }
  }
  return n
}
export const assumedLetLater = (o: HasId, b: boolean): boolean => {
  let q: HasId
  if (b) q = { id: 1 }
  else q = o
  return Array.isArray(q)
}
export const assumedForInit = (o: HasId): number => {
  let n = 0
  for (let q = o, i = 0; i < 2; q = { id: 1 }, i++) if (Array.isArray(q)) n += 1
  return n
}
export const assumedForUpdate = (o: HasId): number => {
  let n = 0
  let q: HasId = { id: 1 }
  for (let i = 0; i < 2; q = o, i++) if (Array.isArray(q)) n += 1
  return n
}
export const assumedCatch = (o: HasId): boolean => {
  let q: HasId = { id: 1 }
  try {
    throw new Error("a")
  } catch {
    q = o
  }
  return Array.isArray(q)
}
export const assumedFinally = (o: HasId): boolean => {
  let q: HasId = { id: 1 }
  try {
    q = { id: 2 }
  } finally {
    q = o
  }
  return Array.isArray(q)
}
export const assumedCase = (o: HasId, k: string): boolean => {
  let q: HasId
  switch (k) {
    case "a": q = o; break
    default: q = { id: 1 }
  }
  return Array.isArray(q)
}
export const assumedChain = (o: HasId): boolean => {
  let q: HasId = { id: 1 }
  let r: HasId = { id: 2 }
  q = r = o
  return Array.isArray(q) && r.id === q.id
}
export const assumedAbsentAssigned = (o: HasId | undefined): boolean => {
  let q: HasId | undefined = o
  q ??= { id: 1 }
  return Array.isArray(q)
}
export const assumedAndAssigned = (o: HasId): boolean => {
  let q: HasId | undefined = { id: 1 }
  q &&= o
  return Array.isArray(q)
}
export const assumedDefault = (o: HasId = { id: 1 }): boolean => Array.isArray(o)
export const assumedFieldDefault = (o: { readonly of?: HasId }): boolean => {
  const { of = { id: 1 } } = o
  return Array.isArray(of)
}
export const assumedItemDefault = (os: readonly HasId[]): boolean => {
  const [first = { id: 1 }] = os
  return Array.isArray(first)
}
const itself = (o: HasId): HasId => o
export const assumedCall = (o: HasId): boolean => Array.isArray(itself(o))
export const assumedCallOfGiven = (f: () => HasId): boolean => Array.isArray(f())
const HELD: { readonly of: HasId } = { of: { id: 1 } }
/** What is in an object is not followed: an entry more than it needs. */
export const assumedHeld = (): boolean => Array.isArray(HELD.of)
export const assumedFilled = (o: HasId): number => [{ id: 1 }].fill(o).flat().length
export const assumedSortedOf = (os: readonly (readonly number[])[]): number => os.toSorted().flat().length
export const knownLetLater = (b: boolean): boolean => {
  let q: HasId
  if (b) q = { id: 1 }
  else q = { id: 2 }
  return Array.isArray(q)
}
export const knownNullFirst = (b: boolean): string => {
  let q: HasId | null = null
  if (b) q = { id: 1 }
  return typeof q
}
export const knownAbsentFirst = (b: boolean): string => {
  let q: HasId | undefined = undefined
  if (b) q = { id: 1 }
  return typeof q
}
const down = (n: number): HasId => (n > 0 ? down(n - 1) : { id: 0 })
export const knownAgain = (n: number): boolean => Array.isArray(down(n))
export const knownNew = (x: number): boolean => Array.isArray(new Point(x))
// Nothing makes another kind of a value that is there: not the code that it was handed to.
export const knownHandedOut = (f: (o: HasId) => number): boolean => {
  const o: HasId = { id: 1 }
  return f(o) > 0 && Array.isArray(o)
}

// `concat` asks the list and each argument whether it is a list.
export const assumedConcatOf = (a: readonly number[]): number => a.concat([1, 2]).length
export const assumedConcatWith = (b: readonly number[]): number => [1, 2].concat(b).length
export const knownConcat = (n: number): number => [n].concat([n, n]).length

// `const zero: {} = 0` and then `const d: Dict = zero`: a primitive has the type of a dictionary.
export const assumedTruthOfDict = (o: Dict): number => (o ? 1 : 2)
export const assumedNotDict = (o: Dict): boolean => !o
export const assumedTruthOfMaybeDict = (o: Dict | undefined): number => (o ? 1 : 2)
export const assumedDictIsText = (o: Dict): boolean => typeof o === "string"
export const assumedGivenPrimitive = (o: Dict): string => kindOf(o)
export const knownDictIsAbsent = (o: Dict | undefined): boolean => typeof o === "undefined"
export const knownTruthOfMap = (o: ReadonlyMap<string, number> | undefined): number => (o ? 1 : 2)
