// T-P6-407: a depth of `flat`, whose declared result counts it. The type of an expression may be claimed, so the depth is what is written.
type Deep = readonly (readonly (readonly number[])[])[]
const count = (n: number): number => n + 1
const isOne = (d: number): d is 1 => d !== 0
const CLAIMED = count(1) as 1
const ONE = 1
const NAMED = ONE
const CAST = 1 as number as 1
const LEVELS = { one: 1, two: 2 } as const
const ZERO = 0
const NONE: 1 | undefined = undefined

// --- refused: the program does not write the depth
export const cast = (xs: Deep): number => xs.flat(count(1) as 1).length
export const constant = (xs: Deep): number => xs.flat(CLAIMED).length
export const local = (xs: Deep): number => { const d = count(1) as 1; return xs.flat(d).length }
export const predicate = (xs: Deep, d: number): number => (isOne(d) ? xs.flat(d).length : 0)
export const parameter = (xs: Deep, d: 1): number => xs.flat(d).length
export const side = (xs: Deep, b: boolean): number => xs.flat(b ? 1 : (count(1) as 1)).length
export const field = (xs: Deep, o: { readonly d: 1 }): number => xs.flat(o.d).length
export const variable = (xs: Deep): number => { let d: 1 = 1; for (const x of xs) d = x.length as 1; return xs.flat(d).length }
export const letField = (xs: Deep): number => { let o: { d: 1 } = { d: 1 }; o.d = count(1) as 1; return xs.flat(o.d).length }
export const orClaimed = (xs: Deep): number => xs.flat(ZERO || (count(1) as 1)).length

// --- refused: it writes another
export const other = (xs: Deep): number => xs.flat(2 as 1).length
export const otherSide = (xs: Deep, b: boolean): number => xs.flat((b ? 1 : 2) as 1).length

// --- accepted
export const written = (xs: Deep): number => xs.flat(1).length
export const named = (xs: Deep): number => xs.flat(NAMED).length
export const casts = (xs: Deep): number => xs.flat(CAST).length
export const sides = (xs: Deep, b: boolean): number => xs.flat(b ? ONE : 1).length
export const member = (xs: Deep): number => xs.flat(LEVELS.two).length
export const memberByKey = (xs: Deep): number => xs.flat(LEVELS["two"]).length
export const or = (xs: Deep): number => xs.flat(ZERO || ONE).length
export const and = (xs: Deep): number => xs.flat(ONE && LEVELS.two).length
export const nullish = (xs: Deep): number => xs.flat(NONE ?? ONE).length
export const notAsked = (xs: Deep): number => xs.flat(ONE || (count(1) as 1)).length
export const negated = (xs: Deep): number => xs.flat(-(-1) as 1).length
export const unwritten = (xs: Deep): number => { let d: 1 = 1; return xs.flat(d).length }
// Every depth of a flat list gives that list.
export const flatList = (xs: readonly number[], d: number): number => xs.flat(d).length
