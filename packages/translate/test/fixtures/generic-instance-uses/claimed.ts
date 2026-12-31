/** T-P6-773: the default of a destructured field, a `find` that finds only `undefined`, and a type assertion. */

type I = readonly (number | undefined)[]
const us = (n: number): readonly undefined[] => [undefined]
const hs = (n: number): I => [undefined, n]
const ns = (n: number): readonly number[] => [n]
const say = (x: number | undefined): number => x === undefined ? 1 : x
const fd = <T extends I>(t: T): number => say(t.find((u) => u !== undefined))
export const findNone = (n: number): number => fd(us(n))
export const findHole = (n: number): number => fd(hs(n))
export const findNum = (n: number): number => fd(ns(n))
const ds = <T extends { readonly a: number | null | undefined }>(t: T): number => { const { a: b = 6 } = t; return b ?? 50 }
const ra = (n: number): { readonly a: number | undefined } => ({ a: n > 1 ? n : undefined })
const rn = (n: number): { readonly a: number | null } => ({ a: n > 1 ? n : null })
export const dsUndef = (n: number): number => ds(ra(n))
export const dsNull = (n: number): number => ds(rn(n))
export const dsNum = (n: number): number => ds({ a: n })
const a1 = <T extends I>(t: T): number => (t as I)[0] === undefined ? 0 : 5
export const asNone = (n: number): number => a1(us(n))
const a2 = <T extends I>(t: T): number => { let c = 0; for (const x of t as I) c += x === undefined ? 1 : 100; return c }
export const asLoop = (n: number): number => a2(us(n))
const a3 = <T extends number | null | undefined>(t: T): number => (t as number | null | undefined) === null ? 0 : 5
export const asNum = (n: number): number => a3(n)
export const plainAs = (n: number): number => (us(n) as I)[0] === undefined ? 0 : 5
