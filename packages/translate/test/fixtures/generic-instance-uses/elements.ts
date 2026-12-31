/** T-P6-773: the elements that a predicate keeps or finds, a list that a field holds and a predicate claims, and a nil test of a value that has none left. */

type I = readonly (number | undefined)[]
type U = readonly (string | number)[]
const pr = (x: string | number): number => typeof x === "string" ? 1 : x
const sum = (xs: U): number => { let c = 0; for (const x of xs) c += pr(x); return c }
const ns = (n: number): readonly number[] => [n, 5]
const hs = (n: number): I => [undefined, n]
const mix = (n: number): U => ["a", n]
const nums = (t: I): t is readonly number[] => t.every((x) => x !== undefined)
const add = (t: readonly number[]): number => { let c = 0; for (const x of t) c += x; return c }
const fieldList = <T extends { readonly xs: I }>(t: T): number => nums(t.xs) ? add(t.xs) : -3
export const h1 = (n: number): number => fieldList({ xs: hs(n) }) + fieldList({ xs: ns(n) })
const big = <T extends U>(t: T): number => sum(t.filter((u) => pr(u) > 1))
export const h2 = (n: number): number => big(ns(n)) + big(mix(n))
const holes = <T extends I>(t: T): number => add(t.filter((u) => u !== undefined))
export const h3 = (n: number): number => holes(hs(n)) + holes(ns(n))
const kind = <T extends U>(t: T): number => { const x = t.find((u) => typeof u === "number"); return x === undefined ? -1 : x }
export const h4 = (n: number): number => kind(mix(n)) + kind(ns(n))
const kinds = <T extends U>(t: T): number => add(t.filter((u) => typeof u === "number"))
export const h5 = (n: number): number => kinds(mix(n)) + kinds(ns(n))
type A = string | number | boolean | undefined
const notNull = <T extends A>(t: T): number => { if (t === undefined) return 3; return t === null ? 4 : typeof t === "number" ? t : 5 }
const sn = (n: number): string | number | undefined => n > 20 ? undefined : n > 1 ? "a" : n
const nu = (n: number): number | undefined => n > 20 ? undefined : n
const nb = (n: number): number | null | undefined => n > 20 ? undefined : n > 1 ? null : n
export const h6 = (n: number): number => notNull(sn(n)) + notNull(nu(n))
const noNil = <T extends string | number | null | undefined>(t: T): number => { if (t === undefined || t === null) return 3; return t === undefined ? 4 : t === null ? 5 : pr(t) }
export const h7 = (n: number): number => noNil(nb(n))
const rec = <T extends { readonly a: string | number | null | undefined }>(t: T): number => { const u: string | number | null | undefined = t.a; if (u === null) return 1; return u === undefined ? 2 : pr(u) }
export const h8 = (n: number): number => rec({ a: nb(n) })
const loopNil = <T extends readonly (string | number | null | undefined)[]>(t: T): number => { let c = 0; for (const u of t) { if (u === undefined || u === null) c += 1; else c += u === undefined ? 50 : u === null ? 60 : pr(u) } return c }
export const h9 = (n: number): number => loopNil(hs(n)) + loopNil([nb(n), 4])
