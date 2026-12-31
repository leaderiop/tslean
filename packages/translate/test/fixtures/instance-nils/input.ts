/** T-P6-774: the neighbours of the functions in `refused.ts`, which keep Node's value. */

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
