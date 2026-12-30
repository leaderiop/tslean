// T-CHK-04: library calls whose arguments flow into a declared record type, one
// declaration per case (T-P3-15 and its two reviews). `libraryCallFlowRefusal`
// relates each argument to the parameter type of the checker's resolved
// signature; the first call or `new` of a declaration is the one asked about.
import type { ElementFlags } from "typescript/unstable/sync"
export interface Len { readonly length: number }

// Refused: a non-record value reaches a record-typed parameter.
export const fromCallback = (xss: ReadonlyArray<ReadonlyArray<number>>): number => Array.from(xss, (l: Len) => ({ ...l })).length
export const arrayOf = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Array.of<Len>(xs)
export const fill = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => [{ length: 1 }].fill(xs)
export const mapSet = (xs: ReadonlyArray<number>): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", xs)
export const fromString = (s: string): ReadonlyArray<Len> => Array.from<Len>(s)
export const fromMapCallback = (m: ReadonlyMap<string, number>): ReadonlyArray<Len> => Array.from(m, (l: Len) => l)
export const mapFromMap = (m: ReadonlyMap<string, ReadonlyArray<number>>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
export const values = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Object.values<Len>({ field: xs })
export const replaceCallback = (s: string): string => s.replace("a", (m: Len) => `${({ ...m }).length}`)

// Negative controls: the same callees with record-typed arguments.
export const okFromCallback = (ls: ReadonlyArray<Len>): number => Array.from(ls, (l: Len) => ({ ...l })).length
export const okArrayOf = (l: Len): ReadonlyArray<Len> => Array.of<Len>(l)
export const okFill = (l: Len): ReadonlyArray<Len> => [{ length: 1 }].fill(l)
export const okMapSet = (l: Len): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", l)
export const okFromString = (s: string): ReadonlyArray<string> => Array.from<string>(s)
export const okFromMapCallback = (m: ReadonlyMap<string, Len>): ReadonlyArray<Len> => Array.from(m.values(), (l: Len) => l)
export const okMapFromMap = (m: ReadonlyMap<string, Len>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
export const okValues = (l: Len): ReadonlyArray<Len> => Object.values<Len>({ field: l })
export const okReplaceCallback = (s: string): string => s.replace("a", (m: string) => `${m}!`)

// No arguments: nothing to relate.
export const noArguments = (): ReadonlyMap<string, Len> => new Map<string, Len>()
export const noArgumentCall = (): number => Math.random()

// Panic containment: a user type that shadows a library element container's
// name but is no type reference (an interface keyed by `symbol`, which the
// mapper cannot take). The walk reaches `typeArguments` with a handle the
// native checker panics on; the adapter contains it.
interface Iterator { readonly [k: symbol]: number }
declare function takesIterator(it: Iterator): void
// @ts-expect-error the argument is deliberately not an Iterator: the walk must still end in a result
export const nonReferenceContainer = (xs: ReadonlyArray<number>): void => takesIterator(xs)

// A union parameter type the mapper cannot take whole: the walk keeps the
// constituents the argument is assignable to.
export const unionParam = (xs: ReadonlyArray<number>): ReadonlyArray<Len | string> => Array.of<Len | string>(xs)

// T-FLOW-11: one probe per rule of the total relation (spec 007 §6) and per residual outcome. The callee is
// a user `declare function`, so the parameter type is exactly the one under test; the argument is a non-record
// value (`xs`, an array: structurally a `Len`) unless the declaration says otherwise.
export interface Tagged { readonly tag: string }

// R3: an intersection parameter. R5: a tuple with optional and rest elements.
declare function takesIntersection(x: Len & Tagged): void
// @ts-expect-error the array has no `tag`: only the flow of the array into `Len` is under test
export const intersectionParam = (xs: ReadonlyArray<number>): void => takesIntersection(xs)
declare function takesIntersectionOf(x: Iterable<Len> & { readonly extra?: number }): void
export const intersectionIterable = (xs: ReadonlyArray<ReadonlyArray<number>>): void => takesIntersectionOf(xs)
declare function takesTuple(t: readonly [Len, Len?, ...Len[]]): void
export const tupleParam = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): void => takesTuple([a, b])
export const tupleRest = (a: Len, b: Len, c: ReadonlyArray<number>): void => takesTuple([a, b, c])
export const okTuple = (a: Len, b: Len, c: Len): void => takesTuple([a, b, c])
export const okTupleShort = (a: Len): void => takesTuple([a])

// R8: a parameter that can hold no declared record.
declare function takesNumber(n: number): void
declare function takesAny(x: any): void
declare function takesUnknown(x: unknown): void
declare function takesPrimitives(x: string | number | boolean | bigint | symbol | undefined | null): void
export const vacuousNumber = (): void => takesNumber(1)
export const vacuousAny = (xs: ReadonlyArray<number>): void => takesAny(xs)
export const vacuousUnknown = (xs: ReadonlyArray<number>): void => takesUnknown(xs)
export const vacuousPrimitives = (s: string): void => takesPrimitives(s)

// R9: a parameter the relation cannot take apart. A type parameter, a mapped type and a conditional type of the
// enclosing generic function stay unresolved at the call.
declare function takesT<T>(x: T): void
export function genericParam<T>(x: T, xs: ReadonlyArray<number>): void {
  // @ts-expect-error an array is no `T`: the parameter type stays the unresolved `T`
  takesT<T>(xs)
}
declare function takesMapped<T>(x: { readonly [K in keyof T]: Len }): void
export function mappedParam<T>(xs: ReadonlyArray<number>): void {
  // @ts-expect-error the mapped type over `T` stays unresolved
  takesMapped<T>(xs)
}
declare function takesConditional<T>(x: T extends string ? Len : number): void
export function conditionalParam<T>(xs: ReadonlyArray<number>): void {
  // @ts-expect-error the conditional type over `T` stays unresolved
  takesConditional<T>(xs)
}
// R9 (a): the argument holds no non-record value at any depth, so nothing can land at a declared record.
export interface Chain { readonly next: Chain | undefined }
export function genericRecordArg<T>(c: Chain): void {
  // @ts-expect-error as above, with an argument whose every value is a record (or nothing)
  takesMapped<T>(c)
}
// R9 (b) for a record argument that holds a non-record value at depth.
export interface Wrapper { readonly inner: Len }
export function genericWrappedArg<T>(w: Wrapper): void {
  // @ts-expect-error as above, with a record whose field holds a number
  takesMapped<T>(w)
}

// R5: a tuple the mapper does not take (an `any` element) is related element-wise by kind.
declare function takesMixedTuple(t: readonly [Len, any?, ...Len[]]): void
export const mixedTupleRequired = (a: ReadonlyArray<number>, l: Len): void => takesMixedTuple([a, 1, l])
export const mixedTupleRest = (l: Len, a: ReadonlyArray<number>): void => takesMixedTuple([l, 1, a])
export const okMixedTuple = (l: Len, m: Len): void => takesMixedTuple([l, 1, m])
export const okMixedTupleShort = (l: Len): void => takesMixedTuple([l])
declare function takesPair<T>(p: readonly [Len, T]): void
// R5 with an element it cannot relate: T stays unresolved.
export function pairResidual<T>(l: Len): void {
  // @ts-expect-error the pair is built from the unresolved `T`
  takesPair<T>([l, 1])
}
// R5 variadic element: the spread `T` is constrained to an array of `Len`, so what it takes is arrays of `Len`.
declare function takesVariadic<T extends ReadonlyArray<Len>>(p: readonly [Len, ...T]): void
export function variadicFlow<T extends ReadonlyArray<Len>>(l: Len, a: ReadonlyArray<number>): void {
  // @ts-expect-error the spread is built from the unresolved `T`
  takesVariadic<T>([l, a])
}

// R2 and R3 with an argument that relates cleanly.
export const okUnionParam = (l: Len): ReadonlyArray<Len | string> => Array.of<Len | string>(l)
declare function takesIntersectionOk(x: Iterable<Len> & { readonly extra?: number }): void
export const okIntersectionIterable = (ls: ReadonlyArray<Len>): void => takesIntersectionOk(ls)

// R4 with an argument whose elements it learns from its own type (a generator).
export const fromGenerator = (g: Generator<ReadonlyArray<number>>): ReadonlyArray<Len> => Array.from<Len>(g)
export const okFromGenerator = (g: Generator<Len>): ReadonlyArray<Len> => Array.from<Len>(g)

declare function takesIterable(x: Iterable<Len>): void
export const iterableParam = (xs: ReadonlyArray<ReadonlyArray<number>>): void => takesIterable(xs)
export const okIterableParam = (ls: ReadonlyArray<Len>): void => takesIterable(ls)
export const iterableOfSet = (s: ReadonlySet<ReadonlyArray<number>>): void => takesIterable(s)
declare function takesBoth(x: Iterable<Len> & Iterable<Len | string>): void
export const okBothIterable = (ls: ReadonlyArray<Len>): void => takesBoth(ls)
export const bothIterable = (xs: ReadonlyArray<ReadonlyArray<number>>): void => takesBoth(xs)

// R7: an index signature the mapper does not take (an `any` property beside it).
export type Bag = { readonly a: Len }
export type Arrays = { readonly a: ReadonlyArray<number> }
declare function takesIndexed(x: { readonly [k: string]: Len; readonly meta?: any }): void
export const indexedParam = (arrays: Arrays): void => takesIndexed(arrays)
export const okIndexedParam = (bag: Bag): void => takesIndexed(bag)

// R6: a callable type the mapper does not take (an `any` rest parameter).
declare function takesCallable(f: { (x: number, ...rest: any[]): Len }): void
export const callableResult = (): void => takesCallable((x: number) => [x])
export const okCallableResult = (): void => takesCallable((x: number) => ({ length: x }))
declare function takesPassing(f: { (x: Len, ...rest: any[]): number }): void
export const callableParam = (): void => takesPassing((x: Len) => x.length)
declare function takesPassingAny(f: { (...rest: any[]): number }): void
export const callableAnyParam = (): void => takesPassingAny((x: Len) => x.length)

// Mutation probes: one declaration per branch of the relation.
export const unionWithRelated = (xs: ReadonlyArray<number>): ReadonlyArray<Len | ReadonlyArray<number>> => Array.of<Len | ReadonlyArray<number>>(xs)
export const mixedTupleRestLater = (l: Len, m: Len, a: ReadonlyArray<number>): void => takesMixedTuple([l, 1, m, a])
export const fromLiteral = (): ReadonlyArray<Len> => Array.from<Len>("abc")
export type ArrayLikeRecord = { readonly 0: ReadonlyArray<number>; readonly length: number }
declare function takesArrayLike(x: ArrayLike<Len>): void
export const arrayLikeArgument = (a: ArrayLikeRecord): void => takesArrayLike(a)
export enum Letter { A = "a", B = "b" }
export const enumArgument = (e: Letter): ReadonlyArray<Len> => Array.from<Len>(e)
type Deep = readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, Len]]]]]]]]]
declare function takesDeep(x: Deep): void
export const deepTuple = (a: ReadonlyArray<number>): void => takesDeep([1, [1, [1, [1, [1, [1, [1, [1, [1, a]]]]]]]]])
declare function takesIntersectionResidual<T>(x: Iterable<Len> & T): void
export function intersectionResidual<T>(ls: ReadonlyArray<Len>): void {
  // @ts-expect-error an array is no `T`
  takesIntersectionResidual<T>(ls)
}
declare function takesCallableT<T>(f: { (x: number, ...rest: any[]): T }): void
export function callableUnmappedResult<T>(): void {
  // @ts-expect-error the function returns a number, not the unresolved `T`
  takesCallableT<T>((x: number) => x)
}
declare function takesIndexedT<T>(x: { readonly [k: string]: T; readonly meta?: any }): void
export function indexedUnmapped<T>(bag: Bag): void {
  // @ts-expect-error a `Len` is no `T`
  takesIndexedT<T>(bag)
}
export interface ShapeA { readonly _tag: "A"; readonly n: number }
export interface ShapeB { readonly _tag: "B" }
export type Shape = ShapeA | ShapeB
export function genericUnionArg<T>(s: Shape): void {
  // @ts-expect-error as above, with a union of records, one of which holds a number
  takesMapped<T>(s)
}
declare function takesChars(x: Iterable<string>): void
export const charsOfEnum = (e: Letter): void => takesChars(e)
export const recordsOfEnum = (e: Letter): void => takesIterable(e)
declare function takesScalarTuple(t: readonly [any, string]): void
export const scalarTuple = (): void => takesScalarTuple([1, "a"])
declare function takesArrays(x: Iterable<ReadonlyArray<number>>): void
export const arraysOfEnum = (e: Letter): void => {
  // @ts-expect-error a letter is no iterable of arrays: only the element type of the parameter matters
  takesArrays(e)
}
declare function takesOptionalLens(x: Iterable<Len | undefined>): void
export const optionalLensOfEnum = (e: Letter): void => takesOptionalLens(e)
type Deep8 = readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, readonly [any, Len]]]]]]]]
declare function takesDeep8(x: Deep8): void
export const deepestTuple = (a: ReadonlyArray<number>): void => takesDeep8([1, [1, [1, [1, [1, [1, [1, [1, a]]]]]]]])

// R8 for an object type the mapper does not take: related when no declared record is reachable in any member.
export const rawTemplate = (t: { readonly raw: ReadonlyArray<string> }): string => String.raw(t, 1, 2)
declare function takesObjectScalar(x: { readonly n: number; readonly f: () => string; readonly u: string | undefined; readonly meta?: any }): void
export const objectScalar = (): void => takesObjectScalar({ n: 1, f: () => "a", u: undefined })
declare function takesObjectRecord(x: { readonly inner: Len; readonly meta?: any }): void
export const objectWithRecord = (xs: ReadonlyArray<number>): void => takesObjectRecord({ inner: xs })
declare function takesObjectUnion(x: { readonly a: string | Len; readonly meta?: any }): void
export const objectWithUnion = (xs: ReadonlyArray<number>): void => takesObjectUnion({ a: xs })
declare function takesObjectCallable(x: { readonly f: () => Len; readonly meta?: any }): void
export const objectWithCallable = (): void => takesObjectCallable({ f: () => ({ length: 1 }) })
declare function takesIntersectionScalar(x: { readonly p: ReadonlyArray<string> & { readonly meta?: any }; readonly meta?: any }): void
export const intersectionScalar = (ss: ReadonlyArray<string>): void => takesIntersectionScalar({ p: ss })
declare function takesIntersectionRecord(x: { readonly p: ReadonlyArray<Len> & { readonly meta?: any }; readonly meta?: any }): void
export const intersectionRecord = (ls: ReadonlyArray<Len>): void => takesIntersectionRecord({ p: ls })
declare function takesNestedIndexed(x: { readonly q: { readonly [k: string]: Len; readonly meta?: any }; readonly meta?: any }): void
export const nestedIndexed = (bag: Bag): void => takesNestedIndexed({ q: bag })
declare function takesCallableObject(x: { (n: number, ...rest: any[]): Len }): void
export const callableObject = (bag: Bag): void => {
  // @ts-expect-error a record is no callable: only the parameter type matters
  takesCallableObject(bag)
}
export interface Loop { readonly next: Loop; readonly meta?: any }
declare function takesLoop(x: Loop): void
export const loopParam = (bag: Bag): void => {
  // @ts-expect-error a record is no `Loop`
  takesLoop(bag)
}
declare function takesEntryIterable(x: Iterable<readonly [string, Len]>): void
export const entriesOfEnum = (e: Letter): void => {
  // @ts-expect-error a letter is no iterable of entries
  takesEntryIterable(e)
}
declare function takesMapIterable(x: Iterable<ReadonlyMap<string, Len>>): void
export const mapsOfEnum = (e: Letter): void => {
  // @ts-expect-error a letter is no iterable of maps
  takesMapIterable(e)
}
declare function takesDateIterable(x: Iterable<Date>): void
export const datesOfEnum = (e: Letter): void => {
  // @ts-expect-error a letter is no iterable of dates
  takesDateIterable(e)
}
declare function takesShapeIterable(x: Iterable<Shape>): void
export const shapesOfEnum = (e: Letter): void => {
  // @ts-expect-error a letter is no iterable of shapes
  takesShapeIterable(e)
}
// R6 with a signature result that is a union the mapper does not take (`flatMap`'s `U | ReadonlyArray<U>`): the result is
// related by the whole relation, not left unrelated.
export const flatMapRecords = (ls: ReadonlyArray<Len>): ReadonlyArray<Len> => ls.flatMap((l: Len): ReadonlyArray<Len> => [l])
export const flatMapFlow = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => xs.flatMap<Len>((x: number) => [x])

// T-FLOW-11 review round 1 (F1): a value the callee passes that the mapper does not take (`any`, `unknown`) is
// related to the argument function's parameter at any depth: a record inside an array, a Map, a Set or a tuple is
// reached too, not only a top-level one.
export type Xss = ReadonlyArray<ReadonlyArray<number>>
export const reviverArray = (s: string): unknown => JSON.parse(s, (_k: string, v: ReadonlyArray<Len>) => v)
export const reviverMap = (s: string): unknown => JSON.parse(s, (_k: string, v: ReadonlyMap<string, Len>) => v)
export const reviverSet = (s: string): unknown => JSON.parse(s, (_k: string, v: ReadonlySet<Len>) => v)
export const reviverTuple = (s: string): unknown => JSON.parse(s, (_k: string, v: readonly [Len, Len]) => v)
export const reviverOption = (s: string): unknown => JSON.parse(s, (_k: string, v: Len | undefined) => v)
export const reviverRecord = (s: string): unknown => JSON.parse(s, (_k: string, v: Len) => v)
export const replaceArray = (s: string): string => s.replace("a", (m: string, _p1: ReadonlyArray<Len>) => m)
export const okReviverNumbers = (s: string): unknown => JSON.parse(s, (_k: string, v: ReadonlyArray<number>) => v)
export const okReplaceNumber = (s: string): string => s.replace("a", (m: string, _p1: number) => m)
declare function takesUnknownFn(f: (x: unknown) => void): void
export const unknownPassedArray = (): void => takesUnknownFn((_l: ReadonlyArray<Len>) => undefined)
export const unknownPassedRecord = (): void => takesUnknownFn((_l: Len) => undefined)
declare function takesAnyFn(f: (x: any) => void): void
export const anyPassedArray = (): void => takesAnyFn((_l: ReadonlyArray<Len>) => undefined)
export const okAnyPassed = (): void => takesAnyFn((_l: number) => undefined)
// A rest parameter receives every remaining argument, each of the element type.
export const replaceRest = (s: string): string => s.replace("a", (m: string, ..._rest: ReadonlyArray<Len>) => m)
export const okReplaceRest = (s: string): string => s.replace("a", (m: string, ..._rest: ReadonlyArray<number>) => m)
declare function takesRestCallee(f: (a: string, ...rest: ReadonlyArray<string>) => void): void
export const restOfStrings = (): void => takesRestCallee((_a: string, ..._rest: ReadonlyArray<Len>) => undefined)
export const okRestOfStrings = (): void => takesRestCallee((_a: string, ..._rest: ReadonlyArray<string>) => undefined)

// F2: a union parameter the mapper does not take. An absent argument (`undefined`) and a constituent the value is
// not assignable to must not absorb the flow of the record-bearing one, at every nested site.
declare function takesIterUndef(x: Iterable<Len> | undefined): void
export const optionalArgument = (xss: Xss | undefined): void => takesIterUndef(xss)
export const okOptionalArgument = (ls: ReadonlyArray<Len> | undefined): void => takesIterUndef(ls)
export const absentArgument = (): void => takesIterUndef(undefined)
declare function takesIterOfUnion(x: Iterable<Iterable<Len> | undefined>): void
export const elementOfUnion = (xsss: ReadonlyArray<Xss>): void => takesIterOfUnion(xsss)
export const okElementOfUnion = (lss: ReadonlyArray<ReadonlyArray<Len>>): void => takesIterOfUnion(lss)
export const optionalElement = (xss: Xss): void => takesIterOfUnion([xss, undefined])
declare function takesTupleOfUnion(x: readonly [Iterable<Len> | undefined, any?]): void
export const slotOfUnion = (xss: Xss): void => takesTupleOfUnion([xss])
export const okSlotOfUnion = (ls: ReadonlyArray<Len>): void => takesTupleOfUnion([ls])
declare function takesThunkOfUnion(f: () => Iterable<Len> | undefined): void
export const resultOfUnion = (xss: Xss): void => takesThunkOfUnion(() => xss)
export const okResultOfUnion = (ls: ReadonlyArray<Len>): void => takesThunkOfUnion(() => ls)
declare function takesRecordOfUnion(x: Record<string, Iterable<Len> | undefined>): void
export const valueOfUnion = (bag: { readonly a: Xss }): void => takesRecordOfUnion(bag)
export const okValueOfUnion = (bag: { readonly a: ReadonlyArray<Len> }): void => takesRecordOfUnion(bag)
// No constituent is assignable to the argument: every constituent is a candidate and none may absorb the flow.
declare function takesIterOrScalar(x: Iterable<Len> | number): void
export const noneAssignable = (b: boolean): void => {
  // @ts-expect-error a boolean is neither: the union's constituents are all candidates
  takesIterOrScalar(b)
}

// F3: probes for the paths the first review found untested.
// An optional argument at an unrelatable parameter: the option's payload is a non-record value.
export function optionalNumber<T>(n: number | undefined): void {
  // @ts-expect-error the mapped type over `T` stays unresolved
  takesMapped<T>(n)
}
// R5 optional position: an array at the optional `Len` slot.
declare function takesOptionalSlot(t: readonly [any, Len?, any?]): void
export const optionalSlotFlow = (xs: ReadonlyArray<number>): void => takesOptionalSlot([1, xs])
export const okOptionalSlot = (l: Len): void => takesOptionalSlot([1, l])
// R6 with a passed `unknown`.
declare function takesCallableUnknown(f: { (x: unknown, ...rest: any[]): number }): void
export const callableUnknownParam = (): void => takesCallableUnknown((x: Len) => x.length)
// R7 numeric index: only the index fields reach `Len`, a named field beside it does not.
export type NumberedBag = { readonly 0: Len; readonly a: ReadonlyArray<number> }
declare function takesNumberIndexed(x: { readonly [n: number]: Len; readonly meta?: any }): void
export const numberIndexed = (bag: NumberedBag): void => takesNumberIndexed(bag)
export type NumberedArrays = { readonly 0: ReadonlyArray<number> }
export const numberIndexedFlow = (bag: NumberedArrays): void => takesNumberIndexed(bag)
// A library value inside an object parameter the mapper does not take.
declare function takesObjectDate(x: { readonly d: Date; readonly meta?: any }): void
export const objectWithDate = (xs: ReadonlyArray<number>): void => {
  // @ts-expect-error an array is no object with a date: only the parameter type matters
  takesObjectDate(xs)
}
// F4: a template-literal and a string-mapping parameter hold no record.
declare function takesTemplate(x: `a${string}`): void
declare function takesUppercase(x: Uppercase<string>): void
export const templateParam = (): void => takesTemplate("ab")
export const mappingParam = (): void => takesUppercase("AB")
// A library type whose element the mapper does not take: `Promise.all`'s `PromiseLike<T>` member.
export const promiseAll = (xss: Xss): Promise<ReadonlyArray<Len>> => Promise.all<Len>(xss)
export const okPromiseAll = (ls: ReadonlyArray<Len>): Promise<ReadonlyArray<Len>> => Promise.all<Len>(ls)

// F2: the checker types nested sites carry keep a related constituent from being over-refused. `Len | Iterable<number>`
// is a union the mapper refuses; a value assignable to both is related by the `Iterable<number>` one. Without the
// checker type every constituent would be a candidate and `Len` would flag the array.
declare function takesMixedElements(x: Iterable<Len | Iterable<number>>): void
export const mixedElements = (xss: Xss): void => takesMixedElements(xss)
declare function takesMixedSlot(x: readonly [Len | Iterable<number>, any?]): void
export const mixedSlot = (xs: ReadonlyArray<number>): void => takesMixedSlot([xs])
declare function takesMixedThunk(f: () => Len | Iterable<number>): void
export const mixedResult = (xs: ReadonlyArray<number>): void => takesMixedThunk(() => xs)
declare function takesMixedEntries(x: Iterable<readonly [string, Len | Iterable<number>]>): void
export const mixedEntries = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesMixedEntries(m)
declare function takesMixedFields(x: Record<string, Len | Iterable<number>>): void
export const mixedFields = (bag: { readonly a: ReadonlyArray<number> }): void => takesMixedFields(bag)
declare function takesMixedChars(x: Iterable<Len | Iterable<string>>): void
export const mixedChars = (s: string): void => takesMixedChars(s)
export const mixedEnum = (e: Letter): void => takesMixedChars(e)
declare function takesMixedIndexed(x: { readonly [k: string]: Len | Iterable<number>; readonly meta?: any }): void
export const mixedIndexedArray = (xss: Xss): void => {
  // @ts-expect-error an array is no string-indexed object: only the relation of its elements is under test
  takesMixedIndexed(xss)
}
// An argument function with a rest parameter, the callee passing arguments beyond the function's own.
declare function takesWide(f: { (a: string, b: string, c: string, ...rest: any[]): void }): void
export const restBeyond = (): void => takesWide((_a: string, ..._rest: ReadonlyArray<Len>) => undefined)
declare function takesWideLate(f: { (a: string, b: Len, c: string, ...rest: any[]): void }): void
export const restBeyondLate = (): void => takesWideLate((_a: string, ..._rest: ReadonlyArray<Len>) => undefined)
export const okRestBeyond = (): void => takesWide((_a: string, ..._rest: ReadonlyArray<string>) => undefined)

// A field the argument's own type does not name has no checker type (the tests supply `Shelf` as the mapped argument).
export interface Shelf { readonly rows: Xss }
export interface Shelves { readonly rows: ReadonlyArray<Len> }

// A library value (`lib:Handle`, a named generic reference with no members) inside an object parameter the mapper does not take.
export interface Handle<T> {}
declare function takesObjectHandle(x: { readonly h: Handle<Len>; readonly meta?: any }): void
export const objectWithHandle = (xs: ReadonlyArray<number>): void => {
  // @ts-expect-error an array is no object with a handle: only the parameter type matters
  takesObjectHandle(xs)
}
// A tuple argument supplies its slots, each with its checker type, to an iterable parameter.
export const mixedTuple = (pair: readonly [ReadonlyArray<number>, ReadonlyArray<number>]): void => takesMixedElements(pair)
// An array argument at a tuple parameter supplies its element type to every slot.
declare function takesMixedPair(t: readonly [Len | Iterable<number>, Len | Iterable<number>]): void
export const mixedArrayAtPair = (xss: Xss): void => {
  // @ts-expect-error an array is no pair: only the relation of its elements is under test
  takesMixedPair(xss)
}
// A union in which one constituent is a flow and another a residual: the residual is reported.
declare function takesTaggedOrT<T>(x: Iterable<Len & Tagged> | T): void
export function setOrT<T>(xss: Xss): void {
  // @ts-expect-error the arrays are not tagged and are no unresolved `T`: every constituent is a candidate
  takesTaggedOrT<T>(xss)
}
// An argument union with a flowing constituent (`Xss`) and one that cannot be related (`boolean`: no elements to read).
export const flowAndResidual = (v: Xss | boolean): void => {
  // @ts-expect-error a boolean is not iterable: only the relation of each constituent is under test
  takesIterUndef(v)
}

// T-FLOW-11 review round 2.
// F5: the characters of a string-like argument are plain `string`s. A union constituent equal to the argument's own
// literal or enum type must not absorb their flow into `Len` (a character is no `"abc"` and no `Letter`).
declare function takesLenOrLetter(x: Iterable<Len | Letter>): void
export const charsAbsorbedByEnum = (e: Letter): void => takesLenOrLetter(e)
declare function takesLenOrLetterA(x: Iterable<Len | Letter.A>): void
export const charsAbsorbedByMember = (): void => takesLenOrLetterA(Letter.A)
declare function takesLenOrAbc(x: Iterable<Len | "abc">): void
export const charsAbsorbedByLiteral = (s: "abc"): void => takesLenOrAbc(s)
declare function takesLenOrAB(x: Iterable<Len | "a" | "b">): void
export const charsAbsorbedByLiterals = (k: "a" | "b"): void => takesLenOrAB(k)
export const okCharsOfLiterals = (k: "a" | "b"): void => takesLenOrString(k)
declare function takesArrayLikeLenOrAbc(x: ArrayLike<Len | "abc">): void
export const arrayLikeAbsorbedByLiteral = (s: "abc"): void => takesArrayLikeLenOrAbc(s)
export const fromAbsorbedByLiteral = (): ReadonlyArray<Len | "ab"> => Array.from<Len | "ab">("ab")
export const setAbsorbedByLiteral = (): ReadonlySet<Len | "ab"> => new Set<Len | "ab">("ab")
// The characters are strings: a `string` constituent relates them, whatever the argument's literal or enum type.
declare function takesLenOrString(x: Iterable<Len | string>): void
export const okCharsOfEnum = (e: Letter): void => takesLenOrString(e)
export const okCharsOfLiteral = (s: "abc"): void => takesLenOrString(s)
export const okCharsOfString = (s: string): void => takesLenOrString(s)
export const okCharsOfMember = (): void => takesLenOrString(Letter.B)
declare function takesArrayLikeLenOrString(x: ArrayLike<Len | string>): void
export const okArrayLikeOfLiteral = (s: "abc"): void => takesArrayLikeLenOrString(s)

// F6: an argument that names its elements (a Set's, a Map's entries, a generator's) is related by them, not refused for the
// constituents they cannot be assigned to.
declare function takesLenOrNumber(x: Iterable<Len | number>): void
export const setOfNumbers = (s: ReadonlySet<number>): void => takesLenOrNumber(s)
export const mutableSetOfNumbers = (s: Set<number>): void => takesLenOrNumber(s)
export const setOfArrays = (s: ReadonlySet<ReadonlyArray<number>>): void => takesLenOrNumber(s)
export const arraysOfArrays = (xss: Xss): void => takesLenOrNumber(xss)
export const setOfStrings = (s: ReadonlySet<string>): void => takesLenOrString(s)
export const arrayOfStrings = (xs: ReadonlyArray<string>): void => takesLenOrString(xs)
declare function takesNestedStrings(x: Iterable<Iterable<Len | string>>): void
export const setOfStringArrays = (s: ReadonlySet<ReadonlyArray<string>>): void => takesNestedStrings(s)
declare function takesPairOrLen(x: Iterable<readonly [string, string] | Len>): void
export const mapOfStrings = (m: ReadonlyMap<string, string>): void => takesPairOrLen(m)
export const mutableMapOfStrings = (m: Map<string, string>): void => takesPairOrLen(m)
export const entriesOfStrings = (m: ReadonlyMap<string, string>): void => takesPairOrLen(m.entries())
export const mapOfArrays = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesPairOrLen(m)
declare function takesRecordEntries(x: Iterable<readonly [string, Len]>): void
export const mapOfArraysAtRecord = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesRecordEntries(m)
export const okMapOfRecords = (m: ReadonlyMap<string, Len>): void => takesRecordEntries(m)
declare function takesGenerated(x: Iterable<Len | number>): void
function* numbersGenerated(): Generator<number> { yield 1 }
function* arraysGenerated(): Generator<ReadonlyArray<number>> { yield [1] }
export const okGenerated = (): void => takesGenerated(numbersGenerated())
export const generatedArrays = (): void => takesGenerated(arraysGenerated())

// F7: a Map given where a Set is taken is not related by its element types: it iterates entries.
declare function takesSetOfLen(x: ReadonlySet<Len>): void
export const mapAsSet = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesSetOfLen(m)
export const recordMapAsSet = (m: ReadonlyMap<string, Len>): void => takesSetOfLen(m)
export const okSetAsSet = (s: ReadonlySet<Len>): void => takesSetOfLen(s)
export const okMutableSetAsSet = (s: Set<Len>): void => takesSetOfLen(s)

// F8: a callee passes a value of a numeric enum the project does not declare (a package's: the mapper has no declaration for
// it): its facts mix a union with inert enum facts, it is not inert, and it lands at the `any` the function takes.
declare function takesFlagsCallable(f: { (x: ElementFlags, ...rest: any[]): void }): void
export const flagsAtRecord = (): void => takesFlagsCallable((_l: any) => undefined)
export const okFlagsAtNumber = (): void => takesFlagsCallable((_l: number) => undefined)
// F8: a record argument whose checker type is a union of records: a field of it has no single type.
export interface TagA { readonly kind: "a"; readonly a: ReadonlyArray<number> }
export interface TagB { readonly kind: "b"; readonly a: Len }
declare function takesIndexedUnion(x: { readonly [k: string]: Len | Iterable<number> | string; readonly meta?: any }): void
export const recordUnionAtIndex = (b: TagA | TagB): void => takesIndexedUnion(b)
// F9: a rest FUNCTION TYPE (an array-typed rest lambda is refused TSL-E230) passed to `replace`.
export const restFunctionType = (s: string): string => {
  const h: (m: string, ...rest: ReadonlyArray<Len>) => string = (m) => m
  return s.replace("a", h)
}
// T-FLOW-22: a parameter whose declared type is a type parameter of the callee is related through its base constraint, not through
// the instantiated type (which is the argument's own). One declaration per shape.
declare function takesConstrained<T extends Iterable<Len>>(x: T): void
export const constrainedParam = (xss: Xss): void => takesConstrained(xss)
export const constrainedLens = (ls: ReadonlyArray<Len>): void => takesConstrained(ls)
export const constrainedMutableLens = (ls: Len[]): void => takesConstrained(ls)
export const constrainedSetLens = (s: ReadonlySet<Len>): void => takesConstrained(s)
export const constrainedSetArrays = (s: ReadonlySet<ReadonlyArray<number>>): void => takesConstrained(s)
export const constrainedTupleLens = (t: readonly [Len, Len]): void => takesConstrained(t)
export const constrainedTupleArray = (t: readonly [Len, ReadonlyArray<number>]): void => takesConstrained(t)
export const constrainedExplicit = (xss: Xss): void => takesConstrained<Xss>(xss)
export const constrainedString = (s: string): void => takesConstrained<ReadonlyArray<string>>([s])
declare function takesUnconstrained<T>(x: T): void
export const unconstrainedParam = (xss: Xss): void => takesUnconstrained(xss)
declare function takesBounded<T extends Len>(x: T): void
export const boundedArray = (xs: ReadonlyArray<number>): void => takesBounded(xs)
export const boundedString = (s: string): void => takesBounded(s)
export const boundedLen = (l: Len): void => takesBounded(l)
declare function takesIntersected<T extends Iterable<Len> & Iterable<Len | string>>(x: T): void
export const intersectedParam = (xss: Xss): void => takesIntersected(xss)
export const intersectedLens = (ls: ReadonlyArray<Len>): void => takesIntersected(ls)
// R3 flows the array into the weak record `{ extra?: number }` (as it does for `takesIntersectionOk`), here through the constraint.
declare function takesWeak<T extends Iterable<Len> & { readonly extra?: number }>(x: T): void
export const weakIntersected = (ls: ReadonlyArray<Len>): void => takesWeak(ls)
declare function takesChained<T extends U, U extends V, V extends Iterable<Len>>(x: T): void
export const chainedParam = (xss: Xss): void => takesChained(xss)
export const chainedLens = (ls: ReadonlyArray<Len>): void => takesChained(ls)
// A constraint the relation cannot take apart (an object type the mapper refuses: an `any` property beside a record) adds no finding: the call is related as instantiated, as T-FLOW-11 did.
declare function takesObjectBound<T extends { readonly inner: Len; readonly meta?: any }>(x: T): void
export interface Wrapped { readonly inner: Len }
export const undecomposableBound = (w: Wrapped): void => takesObjectBound(w)
// A circular constraint: declared, and the checker answers none. Related by the type parameter itself (a residual, R9b), never by the instantiated type.
// @ts-expect-error `T` and `U` constrain each other
declare function takesCircular<T extends U, U extends T>(x: T): void
export const circularArray = (xss: Xss): void => takesCircular(xss)
export const circularLink = (l: Link): void => takesCircular(l)
export const circularScalar = (n: number): void => takesCircular(n)
// A recursive constraint: the base constraint mentions the parameter itself.
export interface Link { readonly next?: Link }
declare function takesLinked<T extends { readonly next?: T }>(x: T): void
export const linkedRecord = (l: Link): void => takesLinked(l)
declare function takesBox<T extends Box<T>>(x: T): void
export interface Box<T> { readonly value: T }
export const boxedRecord = (b: Box<Box<never>>): void => takesBox(b)
// Only the signature's own type parameters count: a class's is instantiated (`ReadonlyArray<Len>#includes` takes the `Len` itself), and a
// parameter that merely mentions the type parameter (`ReadonlyArray<T>`) is not one.
declare function takesNestedBound<T extends Len>(xs: ReadonlyArray<T>): void
export const nestedBound = (xss: Xss): void => takesNestedBound(xss)
export const classParam = (ls: ReadonlyArray<Len>, l: Len): boolean => ls.includes(l)
declare class Pile<T extends Iterable<Len>> { add(x: T): void }
export const classConstrained = (pile: Pile<Xss>, xss: Xss): void => pile.add(xss)
// The second of two parameters, and a rest parameter of the type parameter.
declare function takesSecond<A, B extends Iterable<Len>>(a: A, b: B): void
export const secondConstrained = (xss: Xss): void => takesSecond(1, xss)
export const firstFree = (xss: Xss, ls: ReadonlyArray<Len>): void => takesSecond(xss, ls)
declare function takesMany<T extends Iterable<Len>>(...xs: T[]): void
export const manyConstrained = (xss: Xss): void => takesMany(xss, xss)
export const manyLens = (ls: ReadonlyArray<Len>): void => takesMany(ls, ls)
// A constrained construct signature: `new C(x)` relates its argument through the constructor's constraint too.
declare class Holder { constructor(items: Iterable<Len>) }
declare class GenericHolder<T extends Iterable<Len>> { constructor(items: T) }
export const holderOfArrays = (xss: Xss): void => { void new GenericHolder(xss) }
export const holderOfLens = (ls: ReadonlyArray<Len>): void => { void new GenericHolder(ls) }
// F7: an array at a `Record<number, Len>` is related by the index rule (R7), not refused as another kind of container.
declare function takesNumberRecord(x: Record<number, Len>): void
export const okArrayAtNumberRecord = (ls: ReadonlyArray<Len>): void => takesNumberRecord(ls)
export const arrayAtNumberRecord = (xss: Xss): void => takesNumberRecord(xss)
// F7: through an option on both sides.
declare function takesOptionalSet(x: ReadonlySet<Len> | undefined): void
export const optionalMapAsSet = (m: ReadonlyMap<string, ReadonlyArray<number>> | undefined): void => takesOptionalSet(m)
export const okOptionalSetAsSet = (s: ReadonlySet<Len> | undefined): void => takesOptionalSet(s)
// F7: a tuple is an array of its elements' union: a tuple at an array parameter is not a container of another kind.
declare function takesLens(x: ReadonlyArray<Len>): void
export const tupleAtArray = (pair: readonly [Len, Len]): void => takesLens(pair)
export const tupleOfArraysAtArray = (pair: readonly [Xss, Xss]): void => takesLens(pair)
// Library callees whose parameter IS a constrained type parameter (`Object.assign<T extends {}, U>`, `Object.freeze<T extends ...>`,
// `Promise.all<T extends readonly unknown[] | []>`): the catalogue has them, and a constraint no declared record is reachable in
// relates vacuously (R8), so none is newly refused.
export const assignParam = (a: Len, b: Len): Len => Object.assign(a, b)
export const assignArray = (xs: number[]): number[] => Object.assign(xs, { a: 1 })
export const freezeRecord = (a: Len): Readonly<Len> => Object.freeze(a)
export const freezeFields = (t: { x: number }): Readonly<{ x: number }> => Object.freeze(t)
export const freezeArray = (xs: number[]): readonly number[] => Object.freeze(xs)
export const allArray = (xs: Promise<ReadonlyArray<number>>[]): Promise<ReadonlyArray<number>[]> => Promise.all(xs)
export const allTuple = (a: Promise<Len>, b: Promise<string>): Promise<[Len, string]> => Promise.all([a, b])
export const raceArray = (xs: Promise<ReadonlyArray<number>>[]): Promise<ReadonlyArray<number>> => Promise.race(xs)
export const createParam = (l: Len): unknown => Object.create(l)
// T-FLOW-29: a parameter that MENTIONS a constrained type parameter of the callee below its top is related through the constraint at
// each place the type parameter occurs (the callee knows those values only as its constraint); an unconstrained one stands for its
// instantiation. One declaration per shape, each with an accepted control.
export const nestedLens = (ls: ReadonlyArray<Len>): void => takesNestedBound(ls)
declare function takesNestedMutable<T extends Len>(xs: T[]): void
export const nestedMutable = (xss: number[][]): void => takesNestedMutable(xss)
export const nestedMutableLens = (ls: Len[]): void => takesNestedMutable(ls)
declare function takesNestedSet<T extends Len>(s: ReadonlySet<T>): void
export const nestedSet = (s: ReadonlySet<ReadonlyArray<number>>): void => takesNestedSet(s)
export const nestedSetLens = (s: ReadonlySet<Len>): void => takesNestedSet(s)
declare function takesNestedPair<T extends Len>(pair: readonly [T, T]): void
export const nestedPair = (pair: readonly [Len, ReadonlyArray<number>]): void => takesNestedPair(pair)
export const nestedPairLens = (pair: readonly [Len, Len]): void => takesNestedPair(pair)
declare function takesNestedOption<T extends Len>(x: T | undefined): void
export const nestedOption = (xs: ReadonlyArray<number> | undefined): void => takesNestedOption(xs)
export const nestedOptionLen = (l: Len | undefined): void => takesNestedOption(l)
declare function takesNestedMaker<T extends Len>(make: () => T): void
export const nestedMaker = (xs: ReadonlyArray<number>): void => takesNestedMaker(() => xs)
export const nestedMakerLen = (l: Len): void => takesNestedMaker(() => l)
declare function takesNestedBox<T extends Len>(box: Box<T>): void
export const nestedBox = (b: Box<ReadonlyArray<number>>): void => takesNestedBox(b)
export const nestedBoxLen = (b: Box<Len>): void => takesNestedBox(b)
declare function takesNestedRecord<T extends Len>(r: Readonly<Record<number, T>>): void
export const nestedRecord = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => takesNestedRecord(r)
export const nestedRecordLens = (r: Readonly<Record<number, Len>>): void => takesNestedRecord(r)
// A Map's values and keys, and an index signature's values, are what the callee reads there (`m.values()`, `m.keys()`, `x[k]`): the
// non-generic `ReadonlyMap<string, Len>` and `{ readonly [k: string]: Len }` are refused by R1 at `(value)` (the controls below).
declare function takesNestedMap<T extends Len>(m: ReadonlyMap<string, T>): void
export const nestedMap = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesNestedMap(m)
export const nestedMapLens = (m: ReadonlyMap<string, Len>): void => takesNestedMap(m)
declare function takesNestedMutableMap<T extends Len>(m: Map<string, T>): void
export const nestedMutableMap = (m: Map<string, ReadonlyArray<number>>): void => takesNestedMutableMap(m)
export const nestedMutableMapLens = (m: Map<string, Len>): void => takesNestedMutableMap(m)
declare function takesNestedMapKey<T extends Len>(m: ReadonlyMap<T, string>): void
export const nestedMapStringKeys = (m: ReadonlyMap<string, string>): void => takesNestedMapKey(m)
export const nestedMapKeyLens = (m: ReadonlyMap<Len, string>): void => takesNestedMapKey(m)
declare function takesNestedIndex<T extends Len>(x: { readonly [k: string]: T }): void
export const nestedIndex = (x: { readonly [k: string]: ReadonlyArray<number> }): void => takesNestedIndex(x)
export const nestedIndexLens = (x: { readonly [k: string]: Len }): void => takesNestedIndex(x)
declare function takesLenMap(m: ReadonlyMap<string, Len>): void
export const lenMapArrays = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesLenMap(m)
declare function takesLenIndex(x: { readonly [k: string]: Len }): void
export const lenIndexArrays = (x: { readonly [k: string]: ReadonlyArray<number> }): void => takesLenIndex(x)
// The argument's own key and value types filter a union at a Map key or value (R2: the members the argument is assignable to, a bare `T`
// read as its constraint), so a member the relation cannot take apart (a record beside an `any` field, R9b) does not mask the flow at `T`.
// The mapper refuses each of these parameter types as instantiated (a union of a record with another member), so the `Len` controls
// are refused by that residual, as the non-generic `takesLenOrHolderMap` / `takesLenOrHolderIndex` are: no accepted control exists.
declare function takesMapOrHolder<T extends Len>(m: ReadonlyMap<string, T | { readonly inner: Len; readonly tag?: any }>): void
export const mapOrHolderArrays = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesMapOrHolder(m)
export const mapOrHolderLens = (m: ReadonlyMap<string, Len>): void => takesMapOrHolder(m)
declare function takesIndexOrHolder<T extends Len>(x: { readonly [k: string]: T | { readonly inner: Len; readonly tag?: any } }): void
export const indexOrHolderArrays = (x: { readonly [k: string]: ReadonlyArray<number> }): void => takesIndexOrHolder(x)
export const indexOrHolderLens = (x: { readonly [k: string]: Len }): void => takesIndexOrHolder(x)
declare function takesKeyOrHolder<T extends Len>(m: ReadonlyMap<T | { readonly inner: Len; readonly tag?: any }, string>): void
export const keyOrHolderStrings = (m: ReadonlyMap<string, string>): void => takesKeyOrHolder(m)
// The key form with a value type unlike the key's: the key side is filtered by the argument's KEY type (`string`), not its value type.
declare function takesKeyOrHolderNumbers<T extends Len>(m: ReadonlyMap<T | { readonly inner: Len; readonly tag?: any }, number>): void
export const keyOrHolderNumbers = (m: ReadonlyMap<string, number>): void => takesKeyOrHolderNumbers(m)
// A number index signature alone: with no string one it is the one related (`x[0]` reads a value of the argument's string signature).
declare function takesNumberIndex<T extends Len>(x: { readonly [n: number]: T }): void
export const numberIndexArrays = (x: { readonly [k: string]: ReadonlyArray<number> }): void => takesNumberIndex(x)
export const numberIndexLens = (x: { readonly [k: string]: Len }): void => takesNumberIndex(x)
// A key the relation cannot take apart (residual) beside a value with a flow: the flow decides, as in every other rule (R1, R4, R5).
declare function takesOpaqueKeyMap<T extends Len>(m: ReadonlyMap<{ readonly length: number; readonly tag?: Len; readonly meta?: any }, T>): void
export const opaqueKeyArrays = (m: ReadonlyMap<string, ReadonlyArray<number>>): void => takesOpaqueKeyMap(m)
export const opaqueKeyLens = (m: ReadonlyMap<string, Len>): void => takesOpaqueKeyMap(m)
// A string and a number index signature: the string one holds every value (`x[k]` for any key), so it is the one related.
declare function takesTwoIndex<T extends Len>(x: { readonly [k: string]: Len; readonly [n: number]: T }): void
export const twoIndexArrays = (x: { readonly [k: string]: ReadonlyArray<number> }): void => takesTwoIndex(x)
export const twoIndexLens = (x: { readonly [k: string]: Len }): void => takesTwoIndex(x)
// A callback value whose type parameter occurs only where the callee PASSES it: R8 (no record reachable in a value of the type: it does not
// look at what a callback is given) would relate the index signature vacuously, so the Map comparison runs first and finds the array the
// callee passes as `extra` (as R6 finds it below the instantiated reading's Map).
declare function takesIndexOfCallbacks<T extends Len>(x: { readonly [k: string]: (item: T, extra: ReadonlyArray<number>) => void }): void
export const indexOfCallbacksLens = (x: { readonly [k: string]: (item: Len, extra: Len) => void }): void => takesIndexOfCallbacks(x)
export const indexOfCallbacksArrays = (x: { readonly [k: string]: (item: Len, extra: ReadonlyArray<number>) => void }): void => takesIndexOfCallbacks(x)
// With no type parameter the Map comparison of the declared reading does not run: the instantiated reading is T-FLOW-11's (the mapper
// refuses the parameter type, R9b), even where relating the values alone would accept.
declare function takesLenOrHolderMap(m: ReadonlyMap<string, Len | { readonly inner: Len; readonly tag?: any }>): void
export const lenOrHolderMapLens = (m: ReadonlyMap<string, Len>): void => takesLenOrHolderMap(m)
declare function takesLenOrHolderIndex(x: { readonly [k: string]: Len | { readonly inner: Len; readonly tag?: any } }): void
export const lenOrHolderIndexLens = (x: { readonly [k: string]: Len }): void => takesLenOrHolderIndex(x)
// An argument the mapper does not map is related by its checker type (T-FLOW-33, C01.27): a union of two Maps by each Map.
export const unionMapArrays = (m: ReadonlyMap<string, number[]> | Map<string, ReadonlyArray<number>>): void => takesNestedMap(m)
export const unionLenMapArrays = (m: ReadonlyMap<string, number[]> | Map<string, ReadonlyArray<number>>): void => takesLenMap(m)
// `Readonly<Record<number, X>>` (a numeric index signature, TSL-E104) does not map, as an argument or as a parameter: the argument is related by its checker
// type, its index signature's values against the parameter's (T-FLOW-33, C01.27), with and without the type parameter (`nestedRecord`).
declare function takesLenRecord(r: Readonly<Record<number, Len>>): void
export const lenRecordArrays = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => takesLenRecord(r)
export const lenRecordLens = (r: Readonly<Record<number, Len>>): void => takesLenRecord(r)
// A Map whose keys are records does not map (a Map key is a scalar): its keys and values against the parameter's (T-FLOW-33).
declare function takesLenKeyMap(m: ReadonlyMap<Len, string>): void
export const lenKeyMapArrays = (m: ReadonlyMap<ReadonlyArray<number>, string>): void => takesLenKeyMap(m)
export const lenKeyMapLens = (m: ReadonlyMap<Len, string>): void => takesLenKeyMap(m)
// A recursive constraint whose base constraint mentions the type parameter (`Sized<T>`): a declared object type with data properties is
// a record shape whatever its type arguments, so an array there is a flow, at the top and below it (T-FLOW-34, C01.28); records are not.
export interface Sized<T> { readonly length: number; readonly next?: T }
export interface SizedLink { readonly length: number; readonly next?: SizedLink }
declare function takesNestedChain<T extends Sized<T>>(xs: ReadonlyArray<T>): void
export const nestedChain = (xss: Xss): void => takesNestedChain(xss)
export const nestedChainRecords = (ss: ReadonlyArray<SizedLink>): void => takesNestedChain(ss)
declare function takesIndexedChain<T extends Sized<T>>(xs: { readonly [n: number]: T }): void
export const indexedChain = (xss: Xss): void => takesIndexedChain(xss)
declare function takesChainTop<T extends Sized<T>>(x: T): void
export const chainTopArray = (xs: ReadonlyArray<number>): void => takesChainTop(xs)
export const chainTopRecord = (s: SizedLink): void => takesChainTop(s)
export const chainTopString = (s: string): void => takesChainTop(s)
export const chainTopNever = (x: never): void => takesChainTop(x)
// A recursive constraint the argument of which the mapper does not map (a `Promise`): related by its checker type (T-FLOW-33), no flow.
export interface Thenable<T> { then(f: (value: T) => void): void }
declare function takesThenableTop<T extends Thenable<T>>(x: T): void
export const thenableTop = (p: Promise<never>): void => takesThenableTop(p)
// A record shape with a method (the mapper makes a record of `Sliceable<number[]>`): an array there is a flow, generic or not.
export interface Sliceable<T> { slice(): T }
declare function takesSliceableTop<T extends Sliceable<T>>(x: T): void
export const sliceableTop = (xs: number[]): void => takesSliceableTop(xs)
declare function takesSliceableFixed(x: Sliceable<number[]>): void
export const sliceableFixed = (xs: number[]): void => takesSliceableFixed(xs)
// No record shape: a mapped type (residual by design, out of scope).
declare function takesReadonlyChain<T extends Readonly<Sized<T>>>(x: T): void
export const readonlyChainTop = (xs: ReadonlyArray<number>): void => takesReadonlyChain(xs)
// A conditional type (out of scope, residual by design): no record shape either.
declare function takesConditionalChain<T extends Sized<T>>(xs: ReadonlyArray<T extends string ? never : T>): void
export const conditionalChain = (xss: Xss): void => takesConditionalChain(xss)
// A property-less generic interface (a phantom type parameter, no index or call signature): no record shape (the callee can read
// nothing from it), so an array there is no flow, at the top, below it, and in the non-generic form alike (T-FLOW-34 review F1).
export interface Empty<T> {}
declare function takesEmpty<T extends Empty<T>>(x: T): void
export const emptyTop = (xs: ReadonlyArray<number>): void => takesEmpty(xs)
declare function takesEmptyBox<T extends Len>(x: Empty<T>): void
export const emptyBox = (xs: ReadonlyArray<number>): void => takesEmptyBox<Len>(xs)
declare function takesEmptyFixed(x: Empty<number>): void
export const emptyFixed = (xs: ReadonlyArray<number>): void => takesEmptyFixed(xs)
// The callee PASSES values of the type parameter to the argument (a callback's parameter): they are the caller's own values (the
// instantiation), which the instantiated reading already relates; the constraint says nothing about them.
declare function takesNestedVisitor<T extends Len>(items: ReadonlyArray<T>, visit: (item: T) => void): void
export const nestedVisitorLens = (ls: ReadonlyArray<Len>): void => takesNestedVisitor(ls, (l: Len) => { void l })
// An unconstrained type parameter beside a constrained one stands for its instantiation (`U` is `Len` here): `x` is a `T` (known as a
// `Len`) or a `U` (a `Len`), so an array at `x` is refused; read as `unknown`, the `U` member would relate it vacuously.
declare function takesEither<T extends Len, U>(x: T | U, t: T, u: U): void
export const eitherArray = (xs: ReadonlyArray<number>, l: Len): void => takesEither(xs, xs, l)
export const eitherLen = (l: Len): void => takesEither(l, l, l)
// Only an unconstrained type parameter's instantiation relates these: `U` is `readonly number[]` (inferred or explicit), so `x` may be
// a `U` the callee cannot take for a `Len`; with `U` left as declared, the array would be assignable only to the `T` member (refused).
declare function takesEitherOnly<T extends Len, U>(x: T | U, u: U): void
export const eitherOnlyArrays = (xs: ReadonlyArray<number>): void => takesEitherOnly(xs, xs)
export const eitherOnlyExplicit = (xs: ReadonlyArray<number>): void => takesEitherOnly<Len, ReadonlyArray<number>>(xs, xs)
export const eitherOnlyLen = (xs: ReadonlyArray<number>, l: Len): void => takesEitherOnly(xs, l)
// A union member the argument is assignable to only as what the type parameter stands for (`T` is known as a `Len`): the member
// the relation cannot take apart (a record beside an `any` field, R9b) is not a candidate, so it does not mask the flow at `T`.
declare function takesLenOrHolder<T extends Len>(x: T | { readonly inner: Len; readonly tag?: any }): void
export const lenOrHolderArray = (xs: ReadonlyArray<number>): void => takesLenOrHolder(xs)
export const lenOrHolderLen = (l: Len): void => takesLenOrHolder(l)
// A constraint looser than the explicit type argument finds nothing: the instantiated reading decides, as at the top (T-FLOW-22).
declare function takesNestedLoose<T extends {}>(xs: ReadonlyArray<T>): void
export const nestedLooseExplicit = (xss: Xss): void => takesNestedLoose<Len>(xss)
export const nestedLooseInferred = (xss: Xss): void => takesNestedLoose(xss)
// A nested occurrence of a type parameter whose constraint the checker cannot answer: related by the type parameter itself (R9b).
// @ts-expect-error `T` and `U` constrain each other
declare function takesNestedCircular<T extends U, U extends T>(xs: ReadonlyArray<T>): void
export const nestedCircular = (xss: Xss): void => takesNestedCircular(xss)
// A parameter that mentions only an UNCONSTRAINED type parameter is related as instantiated (T-FLOW-11 unchanged).
declare function takesNestedFree<T>(xs: ReadonlyArray<T>): void
export const nestedFree = (xss: Xss): void => takesNestedFree(xss)
export const nestedFreeExplicit = (xss: Xss): void => takesNestedFree<Len>(xss)
// A callback the mapper does not map (its parameter is a numeric index signature): what the callee passes against its own parameter (T-FLOW-33), through
// an index signature's values, a union's members, a tuple's slots and a reference's type arguments.
declare function visitsArrayRecord(visit: (r: Readonly<Record<number, ReadonlyArray<number>>>) => number): void
declare function visitsLenRecord(visit: (r: Readonly<Record<number, Len>>) => number): void
export const visitsArrays = (): void => visitsArrayRecord((r: Readonly<Record<number, Len>>) => Object.keys(r).length)
export const visitsLens = (): void => visitsLenRecord((r: Readonly<Record<number, Len>>) => Object.keys(r).length)
declare function visitsArrayRecordOrNone(visit: (r: Readonly<Record<number, ReadonlyArray<number>>> | undefined) => number): void
declare function visitsLenRecordOrNone(visit: (r: Readonly<Record<number, Len>> | undefined) => number): void
export const visitsArraysOrNone = (): void => visitsArrayRecordOrNone((r: Readonly<Record<number, Len>> | undefined) => (r === undefined ? 0 : 1))
export const visitsLensOrNone = (): void => visitsLenRecordOrNone((r: Readonly<Record<number, Len>> | undefined) => (r === undefined ? 0 : 1))
declare function visitsArrayRecordPair(visit: (p: readonly [Readonly<Record<number, ReadonlyArray<number>>>, number]) => number): void
declare function visitsLenRecordPair(visit: (p: readonly [Readonly<Record<number, Len>>, number]) => number): void
export const visitsArrayPair = (): void => visitsArrayRecordPair((p: readonly [Readonly<Record<number, Len>>, number]) => p[1])
export const visitsLenPair = (): void => visitsLenRecordPair((p: readonly [Readonly<Record<number, Len>>, number]) => p[1])
declare function visitsArrayRecordList(visit: (rs: ReadonlyArray<Readonly<Record<number, ReadonlyArray<number>>>>) => number): void
declare function visitsLenRecordList(visit: (rs: ReadonlyArray<Readonly<Record<number, Len>>>) => number): void
export const visitsArrayList = (): void => visitsArrayRecordList((rs: ReadonlyArray<Readonly<Record<number, Len>>>) => rs.length)
export const visitsLenList = (): void => visitsLenRecordList((rs: ReadonlyArray<Readonly<Record<number, Len>>>) => rs.length)
// A type argument the callee writes (a method parameter): the callee hands `accept` an array, which the caller's `Sink<Len>` reads as a `Len`.
// Two references to one generic declaration are related type argument by type argument in BOTH directions (T-FLOW-33); `tags` (a numeric
// index signature) keeps the mapper from taking `Sink` as a record.
export interface Sink<T> { accept(t: T): void; readonly tags: Readonly<Record<number, number>> }
declare function feedsArrays(sink: Sink<ReadonlyArray<number>>): void
export const sinkOfLens = (sink: Sink<Len>): void => feedsArrays(sink)
export const sinkOfArrays = (sink: Sink<ReadonlyArray<number>>): void => feedsArrays(sink)
// An index signature beside a property (the mapper refuses it): the property holds a value the index signature does not name, so the
// argument is not read by its index values alone (`extra` lands at the parameter's `Len` as an array): a residual (R9b).
export const lenIndexWithArrayField = (r: { readonly [k: string]: Len; readonly extra: ReadonlyArray<number> }): void => takesLenRecord(r)
// A non-generic type the mapper does not map, handed to a parameter of that very type: related to itself (R1).
export interface Tagged { readonly tags: Readonly<Record<number, Len>> }
declare function takesTagged(t: Tagged): void
export const sameTagged = (t: Tagged): void => takesTagged(t)
// A parameter type that holds no declared record (`unknown`): related vacuously (R8) whatever the argument is.
declare function logsAnything(x: unknown): void
export const logsRecord = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => logsAnything(r)
// A callback's result the mapper does not map, against the result the callee reads (R6 at `(result)`).
declare function makesLenRecord(make: () => Readonly<Record<number, Len>>): void
export const makesArrayRecord = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => makesLenRecord(() => r)
// A union argument with one member the mapper maps and one it does not: a flow in EITHER member refuses.
declare function takesLenMapOrRecord(m: ReadonlyMap<string, Len> | Readonly<Record<number, Len>>): void
export const mapMemberFlows = (m: ReadonlyMap<string, ReadonlyArray<number>> | Readonly<Record<number, Len>>): void => takesLenMapOrRecord(m)
export const recordMemberFlows = (m: ReadonlyMap<string, Len> | Readonly<Record<number, ReadonlyArray<number>>>): void => takesLenMapOrRecord(m)
// Review F1 of T-FLOW-33: an index-signature argument against a parameter with a property, or a second index signature, beside its
// string index: the argument's values land at every member of the parameter, not only at its string index (`x.a`, `x[0]`).
declare function takesOptLenIdx(x: { readonly a?: Len; readonly [k: string]: unknown }): void
export const optLenIdxArrays = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => takesOptLenIdx(r)
export const optLenIdxLens = (r: Readonly<Record<number, Len>>): void => takesOptLenIdx(r)
declare function takesNumIdx(x: { readonly [k: string]: unknown; readonly [i: number]: Len }): void
export const numIdxArrays = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => takesNumIdx(r)
export const numIdxLens = (r: Readonly<Record<number, Len>>): void => takesNumIdx(r)
// Review F2 of T-FLOW-33 (mutation survivors of `relateUnmapped`).
// RA: a type argument the callee never reads (`Phantom`), so the checker accepts any pair, and an argument assignable to no member of
// the union parameter: a member that would relate it (`number`, R8) does not relate it as R2 does a member it is assignable to.
export interface Phantom<T> { readonly tags: Readonly<Record<number, number>> }
declare function takesPhantomLenOrNumber(p: Phantom<Len | number>): void
export const phantomRecord = (p: Phantom<Readonly<Record<number, ReadonlyArray<number>>>>): void => takesPhantomLenOrNumber(p)
// RB: two generic declarations with the same arity and different members: their type arguments are not paired (`item` is an array).
export interface BoxA<T> { readonly item: ReadonlyArray<number>; readonly tags: Readonly<Record<number, number>>; readonly t?: T }
export interface BoxB<T> { readonly item: Len; readonly tags: Readonly<Record<number, number>>; readonly t?: T }
declare function takesBoxB(b: BoxB<Len>): void
export const boxAIntoB = (b: BoxA<Len>): void => takesBoxB(b)
export const boxBIntoB = (b: BoxB<Len>): void => takesBoxB(b)
// RG: tuples of the same length whose slots differ in kind are not related slot by slot.
declare function takesOptPair(p: readonly [Readonly<Record<number, Len>>, Readonly<Record<number, Len>>?]): void
export const requiredIntoOptPair = (p: readonly [Readonly<Record<number, Len>>, Readonly<Record<number, Len>>]): void => takesOptPair(p)
declare function takesRestPair(p: readonly [Readonly<Record<number, Len>>, ...Readonly<Record<number, Len>>[]]): void
export const pairIntoRestPair = (p: readonly [Readonly<Record<number, Len>>, Readonly<Record<number, Len>>]): void => takesRestPair(p)
// RF: a recursive type the mapper does not map: the walk ends as a residual at the depth bound.
export interface Fa { (f: Fa): Readonly<Record<number, Len>> }
export interface Fb { (f: Fb): Readonly<Record<number, Len>> }
declare function takesFb(f: Fb): void
export const faIntoFb = (f: Fa): void => takesFb(f)
// RD: an unmapped argument meets a constrained type parameter below the top (a list's element): the flow names the constraint.
declare function takesRecordList<T extends Readonly<Record<number, Len>>>(rs: ReadonlyArray<T>): void
export const recordListArrays = (rs: ReadonlyArray<Readonly<Record<number, ReadonlyArray<number>>>>): void => takesRecordList(rs)
export const recordListLens = (rs: ReadonlyArray<Readonly<Record<number, Len>>>): void => takesRecordList(rs)
// RC: a union parameter whose assignable members give a flow and a residual: the residual is reported.
declare function takesRecordOrWeak(x: Readonly<Record<number, Len>> | { readonly a?: Len }): void
export const recordOrWeakArrays = (r: Readonly<Record<number, ReadonlyArray<number>>>): void => takesRecordOrWeak(r)
// RE: a Map (its keys records: not mapped) against an object of one index signature, below a type argument the checker does not compare
// (`Phantom`): the kinds differ, so the Map's values are not read as the index signature's.
declare function takesPhantomLenIdx(p: Phantom<{ readonly [k: string]: Len }>): void
export const phantomKeyMap = (p: Phantom<ReadonlyMap<Len, ReadonlyArray<number>>>): void => takesPhantomLenIdx(p)
// T-P2-25: since `Readonly<Record<string, X>>` maps (a `map`, as `{ readonly [k: string]: X }` always did), the unmapped rows above
// spell their index signature with `number` keys (TSL-E104 keeps them unmapped). The string spelling takes the mapped path (R1 at
// `(value)`), as `takesLenIndex` does; against a parameter with a property beside its string index the mapper refuses the parameter
// type, so the `Len` control is refused too (a residual, conservative: R7 relates a mapped RECORD argument there, T-FLOW-36, not a map).
declare function takesLenStringRecord(r: Readonly<Record<string, Len>>): void
export const lenStringRecordArrays = (r: Readonly<Record<string, ReadonlyArray<number>>>): void => takesLenStringRecord(r)
export const lenStringRecordLens = (r: Readonly<Record<string, Len>>): void => takesLenStringRecord(r)
export const optLenIdxStringLens = (r: Readonly<Record<string, Len>>): void => takesOptLenIdx(r)
// T-FLOW-36 (C01.30): a MAPPED record argument against a parameter with a property beside its index signature (`takesOptLenIdx`): each
// field is related against the property of its name as well as against the index signatures (the `unknown` index relates it vacuously,
// while the callee reads `x.a` as a `Len`). Beside a numeric index too (`takesLenBesideNumIdx`).
export const optLenIdxLiteral = (): void => takesOptLenIdx({ a: [1, 2] })
export const optLenIdxRecord = (o: { readonly a: ReadonlyArray<number> }): void => takesOptLenIdx(o)
export const optLenIdxLenLiteral = (): void => takesOptLenIdx({ a: { length: 2 } })
export const optLenIdxOtherKey = (): void => takesOptLenIdx({ b: [1, 2] })
declare function takesLenBesideNumIdx(x: { readonly a: Len; readonly [i: number]: unknown }): void
export const lenBesideNumIdxArray = (): void => takesLenBesideNumIdx({ a: [1, 2] })
export const lenBesideNumIdxLen = (): void => takesLenBesideNumIdx({ a: { length: 2 } })
// A property beside the index that the relation cannot relate (an object type the mapper refuses): a residual, not R7.
declare function takesHandledBesideIdx(x: { readonly a: { readonly h: Handle<Len>; readonly meta?: any }; readonly [k: string]: unknown }): void
export const handledBesideIdx = (h: Handle<Len>): void => takesHandledBesideIdx({ a: { h } })
// The field is related with its checker type (`number[]`): it is assignable to the property's `ReadonlyArray<number>`, which relates it (R2),
// so the property's `Len` member does not refuse it.
declare function takesLenOrArrayBesideIdx(x: { readonly a?: Len | ReadonlyArray<number>; readonly [k: string]: unknown }): void
export const lenOrArrayBesideIdx = (): void => takesLenOrArrayBesideIdx({ a: [1, 2] })

// A property of one text is a constant of its type, which the record of the type leaves out (EL-COMP-018): it flows as a field does.
export const constantItem = (x: { readonly 0: "ab"; readonly length: number }): void => takesArrayLike(x)
export const constantIndexed = (x: { readonly a: "ab"; readonly n: Len }): void => takesIndexed(x)
declare function takesLenBesideIdx(x: { readonly a?: Len; readonly [k: string]: unknown }): void
export const constantBesideIdx = (x: { readonly a: "ab" }): void => takesLenBesideIdx(x)
export const constantInBox = (x: { readonly value: "ab" }): void => takesNestedBox(x)

// T-P6-406: `object` in the constraint of a type parameter says nothing a value could lose. Beside a record shape it does not hide it.
declare function boundField<T extends { readonly a: object }>(x: T): T
declare function boundDeep<T extends { readonly a: { readonly b: object } }>(x: T): T
declare function boundIndex<T extends Record<string, object>>(x: T): T
declare function boundList<T extends readonly object[]>(x: T): T
declare function boundPair<T extends { readonly a: readonly [object, number] }>(x: T): T
declare function boundMap<T extends { readonly m: ReadonlyMap<string, object> }>(x: T): T
declare function boundBelow<T extends object>(xs: readonly T[]): T
declare function boundResult<T extends { readonly f: () => object }>(x: T): T
declare function boundOption<T extends { readonly a: object | undefined }>(x: T): T
declare function boundEither<T extends Len | object>(x: T): T
declare function boundFieldEither<T extends { readonly a: Len | object }>(x: T): T
declare function boundShapes<T extends { readonly a: object } | { readonly a: Len }>(x: T): T
declare function boundBoth<T extends { readonly a: object; readonly b: Len }>(x: T): T
declare function boundIndexEither<T extends Record<string, Len | object>>(x: T): T
declare function boundChain<T extends { readonly a: object; readonly next?: T }>(x: T): T
declare function boundChainEither<T extends { readonly a: Len | object; readonly next?: T }>(x: T): T
declare function boundNumbered<T extends Readonly<Record<number, object>>>(x: T): T
declare function boundNumberedEither<T extends Readonly<Record<number, Len | object>>>(x: T): T
declare function boundNumberedShapes<T extends Readonly<Record<number, object>> | Readonly<Record<number, Len>>>(x: T): T
declare function boundNumberedBelow<T extends object>(x: { readonly [n: number]: T }): void
declare function boundNumberedLens<T extends Readonly<Record<number, Len>> | undefined>(x: T): T
declare function boundTextOr<T extends { readonly a: string | object }>(x: T): T
declare function boundTagged<T extends { readonly k: "a"; readonly v: object } | { readonly k: "b"; readonly v: number }>(x: T): T
declare function boundAnyTag<T extends { readonly v: object }>(x: T): T
declare function boundFunction<T extends Function>(f: T): T
declare function boundBothWays<T extends { readonly a: object; readonly f: (xs: Nums) => void }>(x: T): T
declare function boundGiven<U, T extends { readonly a: U; readonly next?: T }>(x: T, u: U): T
declare function boundListed<T extends Readonly<Record<number, object>>>(xs: readonly T[]): T
declare function unboundRefusedShape(x: { readonly a: Nums; readonly b: Len; readonly tags?: Readonly<Record<number, any>> }): number
declare function boundTaken<T extends { readonly f: (xs: number[]) => void }>(x: T): T
declare function unboundField(x: { readonly a: object }): number
declare function unboundBeside<T extends object>(x: T, y: { readonly a: object }): T
type Nums = readonly number[]
type Numbered = Readonly<Record<number, Nums>>
export const boundFieldList = (a: Nums): number => boundField({ a }).a.length
export const boundFieldMap = (a: ReadonlyMap<string, Len>): number => boundField({ a }).a.size
export const boundFieldDate = (a: Date): number => boundField({ a }).a.getTime()
export const boundFieldFunction = (a: () => number): unknown => boundField({ a })
export const boundDeepList = (b: Nums): number => boundDeep({ a: { b } }).a.b.length
export const boundIndexList = (a: Nums): number => boundIndex({ a }).a.length
export const boundListList = (a: Nums): number => boundList([a]).length
export const boundPairList = (a: Nums): number => boundPair({ a: [a, 1] }).a.length
export const boundMapList = (m: ReadonlyMap<string, Nums>): number => boundMap({ m }).m.size
export const boundBelowList = (a: Nums): number => boundBelow([a]).length
export const boundResultList = (a: Nums): unknown => boundResult({ f: () => a })
export const boundOptionList = (a: Nums | undefined): unknown => boundOption({ a })
export const boundEitherLen = (a: { readonly length: number; readonly z: number }): number => boundEither(a).length
export const boundEitherList = (a: Nums): number => boundEither(a).length
export const boundFieldEitherList = (a: Nums): number => boundFieldEither({ a }).a.length
export const boundShapesList = (a: Nums): number => boundShapes({ a }).a.length
export const boundBothList = (a: Nums): number => boundBoth({ a, b: a }).b.length
export const boundIndexEitherList = (a: Nums): number => boundIndexEither({ a }).a.length
export const boundChainList = (a: Nums): number => boundChain({ a }).a.length
export const boundChainEitherList = (a: Nums): number => boundChainEither({ a }).a.length
export const boundNumberedLists = (r: Numbered): unknown => boundNumbered(r)
export const boundNumberedEitherLists = (r: Numbered): unknown => boundNumberedEither(r)
export const boundNumberedShapesLists = (r: Numbered): unknown => boundNumberedShapes(r)
export const boundNumberedBelowLists = (r: Numbered): unknown => boundNumberedBelow(r)
export const boundNumberedLensLens = (r: Readonly<Record<number, Len>>): unknown => boundNumberedLens(r)
export const boundTextOrList = (a: Nums): unknown => boundTextOr({ a })
export const boundTaggedList = (x: { readonly k: "a"; readonly v: Nums } | { readonly k: "b"; readonly v: number }): unknown => boundTagged(x)
export const boundAnyTagList = (x: { readonly k: "a"; readonly v: Nums } | { readonly k: "b"; readonly v: Nums }): unknown => boundAnyTag(x)
export const boundFunctionItself = (f: () => number): unknown => boundFunction(f)
export const boundBothWaysList = (a: Nums, f: (o: object) => void): unknown => boundBothWays({ a, f })
export const boundGivenObject = (a: Nums, u: object): unknown => boundGiven<object, { readonly a: Nums }>({ a }, u)
export const boundListedNumbered = (rs: readonly Numbered[]): unknown => boundListed(rs)
export const boundFieldDateOr = (a: Date | Len): unknown => boundField({ a })
export const unboundRefusedShapeList = (a: Nums, b: Len): unknown => unboundRefusedShape({ a, b })
export const boundTakenObject = (f: (o: object) => void): unknown => boundTaken({ f })
export const unboundFieldList = (a: Nums): number => unboundField({ a })
export const unboundBesideList = (a: Nums): number => unboundBeside(a, { a }).length

// T-P6-663: a list lands at the `Len` of `KeptA`. `KeptB` and `KeptC` have no `Len` of their own, but `KeptR`, `KeptX` and `KeptQ` lead back to `KeptA`.
export type KeptA = readonly [KeptQ, KeptR, Len, any]
export type KeptB = readonly [unknown, KeptR, unknown, any]
export type KeptC = readonly [KeptQ, unknown, unknown, any]
export interface KeptQ { (): readonly [KeptX, KeptA, any] }
export interface KeptX { (): KeptQ }
export interface KeptR { (): KeptX }
export type NumsKept = readonly [NumsKeptQ, NumsKeptR, Nums, any]
export interface NumsKeptQ { (): readonly [NumsKeptX, NumsKept, any] }
export interface NumsKeptX { (): NumsKeptQ }
export interface NumsKeptR { (): NumsKeptX }
export type LenKept = readonly [LenKeptQ, LenKeptR, Len, any]
export interface LenKeptQ { (): readonly [LenKeptX, LenKept, any] }
export interface LenKeptX { (): LenKeptQ }
export interface LenKeptR { (): LenKeptX }
declare function takesKeptAB(x: KeptA | KeptB): void
declare function takesKeptAC(x: KeptA | KeptC): void
export const keptBehindR = (x: NumsKept): void => takesKeptAB(x)
export const keptBehindQ = (x: NumsKept): void => takesKeptAC(x)
export const keptLen = (x: LenKept): void => takesKeptAB(x)
