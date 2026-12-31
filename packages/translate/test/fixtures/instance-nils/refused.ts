/** T-P6-774: in each function a nil that is there would be taken for a value, or for one that is absent. Those with a type parameter are written for
 * a type that can be something else than what the type argument leaves. */

type Items = readonly (number | undefined)[]
type OrNull = readonly (number | null)[]
type Both = readonly (number | null | undefined)[]
const nones = (n: number): readonly undefined[] => (n > 1 ? [undefined, undefined] : [undefined])
const nulls = (n: number): readonly null[] => (n > 1 ? [null, null] : [null])
const numbers = (n: number): readonly number[] => (n > 1 ? [n] : [])

const tested = <T extends Items>(t: T): number => (t[0] === undefined ? 0 : 5)
export const elementTested = (n: number): number => tested(nones(n))
export const elementOfALiteral = (n: number): number => tested([undefined]) + n
const named = <T extends Items>(t: T): number => { const u = t[0]; return u === undefined ? 0 : 5 }
export const elementNamed = (n: number): number => named(nones(n))
const taken = <T extends Items>(t: T): number => { const [a] = t; return a === undefined ? 0 : 5 }
export const elementTaken = (n: number): number => taken(nones(n))
const kind = <T extends Items>(t: T): number => (typeof t[0] === "undefined" ? 0 : 5)
export const elementKind = (n: number): number => kind(nones(n))
const chainedList = <T extends Items>(t: T | undefined): number => (t?.[0] === undefined ? 0 : 5)
export const elementOfAChain = (n: number): number => chainedList(nones(n))
const defaulted = <T extends Items>(t: T): number => t[0] ?? 9
export const elementOrDefault = (n: number): number => defaulted(nones(n))
const truth = <T extends Items>(t: T): number => (t[0] ? 1 : 100)
export const elementAsATest = (n: number): number => truth(nones(n))
const loop = <T extends Items>(t: T): number => { let c = 0; for (const u of t) c += u === undefined ? 1 : 100; return c }
export const elementOfALoop = (n: number): number => loop(nones(n))
interface R { readonly x: number }
const record = <T extends readonly (R | undefined)[]>(t: T): number => { const r = t[0]; return r === undefined ? 0 : r.x }
export const recordOrNot = (n: number): number => record(nones(n))
const chained = <T extends { readonly a: number | undefined }>(t: T | undefined): number => (t?.a === undefined ? 0 : 5)
const nilField = (n: number): { readonly a: undefined } | undefined => (n > 1 ? { a: undefined } : undefined)
export const fieldOfAChain = (n: number): number => chained(nilField(n))
const deep = <T extends { readonly xs: Items }>(t: T): number => { const r = t.xs; return r[0] === undefined ? 0 : 5 }
const nilList = (n: number): { readonly xs: readonly undefined[] } => ({ xs: nones(n) })
export const deeperDown = (n: number): number => deep(nilList(n))
const plainNil = <T extends { readonly a: number | undefined }>(t: T): number => (t.a === undefined ? 0 : 5)
export const field = (n: number): number => plainNil({ a: undefined }) + n
const member = <T extends readonly [number | undefined, number]>(t: T): number => (t[0] === undefined ? 0 : 5) + t[1]
export const tupleMember = (n: number): number => member([undefined, n])
const orNull = <T extends OrNull>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const onlyNull = (n: number): number => orNull(nulls(n))
export const nullLost = (n: number): number => orNull(numbers(n))
const both = <T extends Both>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const nilLost = (n: number): number => both([n > 1 ? n : undefined])
export const onlyOneNil = (n: number): number => both(nones(n))

const local = <T extends Items>(t: T): number => { const u = t; return u[0] === undefined ? 0 : 5 }
export const listNamed = (n: number): number => local(nones(n))
const inside = <T extends Items>(t: T, n: number): number => [n].map((k) => (t[0] === undefined ? k : 5))[0] ?? 9
export const insideACallback = (n: number): number => inside(nones(n), n)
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

/** Without a type parameter: `null | undefined`, where the value that is there is `null`. */
export const plainNull = (n: number): number => (nulls(n)[0] === null ? 0 : 5)
export const plainNotNull = (n: number): number => (nulls(n)[9] !== null ? 0 : 5)
const nullField = (n: number): { readonly a: null } | undefined => (n > 1 ? { a: null } : undefined)
export const plainChain = (n: number): number => (nullField(n)?.a === null ? 0 : 5)
