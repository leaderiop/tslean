/** T-P6-774: the neighbours of the functions in `refused.ts`, and the instances that T-P6-767 converts. They keep Node's value. */

type Items = readonly (number | undefined)[]
const nones = (n: number): readonly undefined[] => (n > 1 ? [undefined, undefined] : [undefined])
const nulls = (n: number): readonly null[] => (n > 1 ? [null, null] : [null])
const numbers = (n: number): readonly number[] => (n > 1 ? [n] : [])
const holes = (n: number): Items => [n > 1 ? n : undefined, undefined]

const tested = <T extends Items>(t: T): number => (t[0] === undefined ? 0 : 5)
export const elementOfNumbers = (n: number): number => tested(numbers(n))
export const elementOrHole = (n: number): number => tested(holes(n))
const named = <T extends Items>(t: T): number => { const u = t[1]; return u === undefined ? 0 : 5 }
export const namedOfNumbers = (n: number): number => named(numbers(n)) + named(holes(n))
const chained = <T extends { readonly a: number | undefined }>(t: T | undefined): number => (t?.a === undefined ? 0 : 5)
const maybeField = (n: number): { readonly a: number | undefined } | undefined => (n > 1 ? { a: n } : n > 0 ? { a: undefined } : undefined)
export const fieldOfAChain = (n: number): number => chained(maybeField(n))
const itself = <T extends number | undefined>(t: T): number => { let u: T = t; u = t; return u === undefined && t === undefined ? 0 : 5 }
export const onlyItself = (n: number): number => itself(undefined) + n
const handed = <T extends number | undefined>(t: T, n: number): number => { const f = (x: T): number => (x === undefined ? 0 : 5); return f(t) + n }
export const parameterOfALambda = (n: number): number => handed(undefined, n)
const maybeCalled = <T extends (n: number) => number | null | undefined>(t: T | undefined): number => (t?.(1) === null ? 0 : 5)
const orNull = (n: number): number | null => (n > 1 ? n : null)
export const resultOfAMaybeCall = (n: number): number => maybeCalled(n > 0 ? orNull : undefined)
/** A type parameter without a constraint is read at the type argument. */
const free = <T>(t: readonly T[]): boolean => t[0] === undefined
export const unconstrained = (n: number): boolean => free(nones(n))
const freeChain = <T>(t: { readonly a: T } | undefined): boolean => t?.a === undefined
export const unconstrainedChain = (n: number): boolean => freeChain({ a: n > 1 ? undefined : undefined })
const first = <T>(t: readonly T[]): T | undefined => t[0]
export const handedBack = (n: number): number => (first(nones(n)) === undefined ? 0 : 5) + (first(numbers(n)) ?? 7)

/** A type that names one part twice, many times over: each part is looked at once. */
interface P0 { readonly a: number | undefined }
type P1 = readonly [P0, P0]
type P2 = readonly [P1, P1]
type P3 = readonly [P2, P2]
const partOf = <T extends P3>(t: T): number => (t[0][1][0].a === undefined ? 0 : 5)
const p0 = (n: number): P0 => ({ a: n > 1 ? n : undefined })
const p1 = (n: number): P1 => [p0(n), p0(n)]
const p2 = (n: number): P2 => [p1(n), p1(n)]
export const sharedParts = (n: number): number => partOf([p2(n), p2(n)])

/** Instances that leave only a nil, or one of two, where the read is converted from the type of its place (T-P6-767). */
type OrNull = readonly (number | null)[]
type Both = readonly (number | null | undefined)[]
const deep = <T extends { readonly xs: Items }>(t: T): number => { const r = t.xs; return r[0] === undefined ? 0 : 5 }
const nilList = (n: number): { readonly xs: readonly undefined[] } => ({ xs: nones(n) })
export const deeperDown = (n: number): number => deep(nilList(n))
const plainNil = <T extends { readonly a: number | undefined }>(t: T): number => (t.a === undefined ? 0 : 5)
export const field = (n: number): number => plainNil({ a: undefined }) + n
const member = <T extends readonly [number | undefined, number]>(t: T): number => (t[0] === undefined ? 0 : 5) + t[1]
export const tupleMember = (n: number): number => member([undefined, n])
const nullOr = <T extends OrNull>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const nullLost = (n: number): number => nullOr(numbers(n))
const both = <T extends Both>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const nilLost = (n: number): number => both([n > 1 ? n : undefined])
const called = <T extends (n: number) => number | undefined>(t: T): number => (t(1) === undefined ? 0 : 5)
const nil = (n: number): undefined => undefined
export const resultOfACall = (n: number): number => called(nil) + n
const method = <T extends { readonly f: (n: number) => number | undefined }>(t: T): number => { const g = t.f; return g(1) === undefined ? 0 : 5 }
const holder = (n: number): { readonly f: (n: number) => undefined } => ({ f: (x) => undefined })
export const functionNamed = (n: number): number => method(holder(n))
const dictionary = <T extends { readonly m: ReadonlyMap<string, number | undefined> }>(t: T): number => { const r = t.m; return r.size }
export const valuesOfAMap = (n: number): number => dictionary({ m: new Map<string, undefined>([["a", undefined]]) }) + n
const pair = <T extends { readonly p: readonly [number, number | undefined] }>(t: T): number => { const r = t.p; return r[1] === undefined ? 0 : 5 }
const nilPair = (n: number): { readonly p: readonly [number, undefined] } => ({ p: [n, undefined] })
export const tupleDeeper = (n: number): number => pair(nilPair(n))
const nested = <T extends { readonly o: { readonly a: number | undefined } }>(t: T): number => { const r = t.o; return r.a === undefined ? 0 : 5 }
const nilNested = (n: number): { readonly o: { readonly a: undefined } } => ({ o: { a: undefined } })
export const recordDeeper = (n: number): number => nested(nilNested(n))
const sliced = <T extends Items>(t: T): number => (t.slice(0)[0] === undefined ? 0 : 5)
export const elementOfASlice = (n: number): number => sliced(nones(n)) + sliced(holes(n)) + sliced(numbers(n))
const slicedAndTaken = <T extends Items>(t: T): number => { const [a] = t.slice(0); return a === undefined ? 0 : 5 }
export const takenFromASlice = (n: number): number => slicedAndTaken(nones(n)) + slicedAndTaken(holes(n)) + slicedAndTaken(numbers(n))
const slicedOr = <T extends Items>(t: T): number => t.slice(0)[0] ?? 40
export const sliceOrDefault = (n: number): number => slicedOr(nones(n)) + slicedOr(holes(n)) + slicedOr(numbers(n))
const asserted = <T extends Items>(t: T): number => ((t as Items)[0] === undefined ? 0 : 5)
export const typeAssertion = (n: number): number => asserted(holes(n)) + asserted(numbers(n))
const claimed = <T extends Items>(t: T): number => { const u = undefined as number | undefined; return u === undefined ? t.length : 5 }
export const assertionOfANil = (n: number): number => claimed(nones(n))

/** Without a type parameter. */
export const plainElement = (n: number): number => (nones(n)[0] === undefined ? 0 : 5)
export const plainNamed = (n: number): number => { const u = nones(n)[0]; return u === undefined ? 0 : 5 }
export const plainTaken = (n: number): number => { const [a] = nones(n); return a === undefined ? 0 : 5 }
export const plainHole = (n: number): number => { const u = holes(n)[0]; return u === undefined ? 0 : u + 5 }
export const plainOutOfRange = (n: number): number => (nulls(n)[1] === undefined ? 0 : 5)
export const plainKind = (n: number): number => (typeof nulls(n)[1] === "object" ? 0 : 5)
export const plainPop = (n: number): number => { const xs: undefined[] = [undefined]; const u = xs.pop(); return u === undefined ? n : 5 }
const plainField = (n: number): { readonly a: undefined } | undefined => (n > 1 ? { a: undefined } : undefined)
export const plainFieldOfAChain = (n: number): number => (plainField(n)?.a === undefined ? 0 : 5)
