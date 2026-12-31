/** T-P6-774: a nil that is there is not taken for a value, nor for one that is absent, where the type argument leaves only a nil, or one of two, of what
 * the constraint allows. Refused until T-P6-773 converted each read from the type of its place. */


type Items = readonly (number | undefined)[]
type Both = readonly (number | null | undefined)[]
const nones = (n: number): readonly undefined[] => (n > 1 ? [undefined, undefined] : [undefined])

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
const both = <T extends Both>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const onlyOneNil = (n: number): number => both(nones(n))

const local = <T extends Items>(t: T): number => { const u = t; return u[0] === undefined ? 0 : 5 }
export const listNamed = (n: number): number => local(nones(n))
const inside = <T extends Items>(t: T, n: number): number => [n].map((k) => (t[0] === undefined ? k : 5))[0] ?? 9
export const insideACallback = (n: number): number => inside(nones(n), n)
const asserted = <T extends Items>(t: T): number => ((t as Items)[0] === undefined ? 0 : 5)
export const typeAssertion = (n: number): number => asserted(nones(n))
const nullInALoop = <T extends Both>(t: T): number => { let c = 0; for (const u of t) c += u === null ? 1 : u === undefined ? 10 : 100; return c }
const holes = (n: number): Items => [n > 1 ? n : undefined]
export const nilLostInALoop = (n: number): number => nullInALoop(holes(n))
const chainedNull = <T extends { readonly a: number | null | undefined }>(t: T | undefined): number => (t?.a === null ? 0 : 5)
const numberField = (n: number): { readonly a: number } | undefined => (n > 1 ? { a: n } : undefined)
export const nilLostInAChain = (n: number): number => chainedNull(numberField(n))
