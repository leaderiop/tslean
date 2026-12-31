/** T-P6-773: lists, fields, tuples and results that hold only one of the nils the constraint allows. */

type I = readonly (number | undefined)[]
type NU = number | null | undefined
const say = (x: number | undefined): number => x === undefined ? 1 : x
const both = (x: NU): number => x === undefined ? 1 : x === null ? 2 : x
const cnt = (xs: I): number => { let c = 0; for (const x of xs) c += say(x); return c }
const bnt = (xs: readonly NU[]): number => { let c = 0; for (const x of xs) c += both(x); return c }
const us = (n: number): readonly undefined[] => [undefined, undefined]
const zs = (n: number): readonly null[] => [null]
const lu = <T extends I>(t: T): number => cnt(t) + t.length
export const listU = (n: number): number => lu(us(n))
const lz = <T extends readonly NU[]>(t: T): number => bnt(t)
export const listZ = (n: number): number => lz(zs(n)) + lz(us(n)) + lz([n])
const ll = <T extends readonly I[]>(t: T): number => { let c = 0; for (const x of t) c += cnt(x); return c }
export const nested = (n: number): number => ll([us(n)])
const tu = <T extends readonly [number | undefined, NU]>(t: T): number => say(t[0]) + both(t[1])
const mk = (n: number): readonly [undefined, null] => [undefined, null]
export const tuple = (n: number): number => tu(mk(n))
const fn = <T extends () => number | undefined>(t: T): number => say(t())
const gu = (): undefined => undefined
export const fnU = (n: number): number => fn(gu)
export const plainLen = (n: number): number => (zs(n) as readonly (number | null)[]).length
export const plainAt = (n: number): number => (us(n) as I)[0] === undefined ? 0 : 5
export const plainLoop = (n: number): number => { let c = 0; for (const x of zs(n) as readonly (number | null)[]) c += x === null ? 1 : x; return c }
const m1 = <T extends I>(t: T): number => { const u = t as I; return cnt(u) }
export const castLocal = (n: number): number => m1(us(n)) + m1([n])
const m2 = <T extends NU>(t: T): number => both(t as NU)
export const castBoth = (n: number): number => m2(n) + m2(null) + m2(undefined)
const m3 = <T extends NU>(t: T): number => (t as NU) === null ? 0 : 5
export const castTest = (n: number): number => m3(n) + m3(null) + m3(undefined)
const m4 = <T extends { readonly a: NU }>(t: T): number => both((t as { readonly a: NU }).a)
const an = (n: number): { readonly a: null } => ({ a: null })
export const castRec = (n: number): number => m4(an(n)) + m4({ a: n })
const m6 = <T extends readonly [NU]>(t: T): number => { const [a = 6] = t; return a ?? 50 }
const t1 = (n: number): readonly [number | undefined] => [n > 1 ? n : undefined]
const t2 = (n: number): readonly [number | null] => [n > 1 ? n : null]
export const defTup = (n: number): number => m6(t1(n)) + m6(t2(n))
const nu = (n: number): number | undefined => n > 1 ? n : undefined
const m8 = <T extends NU>(t: T): number => both(t ?? null) + both(t || null)
export const nullishN = (n: number): number => m8(nu(n)) + m8(n)
