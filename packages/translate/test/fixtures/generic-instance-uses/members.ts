/** T-P6-773: the members of a list whose result is made of its elements, or is not. */

type I = readonly (number | undefined)[]
type U = readonly (string | number)[]
const say = (x: number | undefined): number => x === undefined ? 1 : x
const pr = (x: string | number): number => typeof x === "string" ? 1 : x
const sum = (xs: U): number => { let c = 0; for (const x of xs) c += pr(x); return c }
const cnt = (xs: I): number => { let c = 0; for (const x of xs) c += say(x); return c }
const ns = (n: number): readonly number[] => [n, 5]
const flt = <T extends I>(t: T): number => cnt(t.filter((u) => u !== undefined))
export const filterNum = (n: number): number => flt(ns(n))
const fl2 = <T extends U>(t: T): number => sum(t.filter((u, i) => i > 0 && u !== "a"))
export const filterUnion = (n: number): number => fl2(ns(n))
const fi2 = <T extends U>(t: T): number => { const x = t.find((u, i) => i > 0); return x === undefined ? 0 : pr(x) }
export const findUnion = (n: number): number => fi2(ns(n))
const re = <T extends U>(t: T): number => t.reduce((a: number, b) => a + pr(b), 0)
export const reduceInit = (n: number): number => re(ns(n))
const mc = <T extends ReadonlyMap<string, string | number>>(t: T): number => { const m: ReadonlyMap<string, string | number> = new Map(t); const x = m.get("a"); return x === undefined ? 0 : pr(x) }
export const mapCopy = (n: number): number => mc(new Map([["a", n]]))
const ma = <T extends U>(t: T): number => sum(t.map((x) => x))
export const mapSame = (n: number): number => ma(ns(n))
const ma2 = <T extends I>(t: T): number => cnt(t.map((x) => x === undefined ? undefined : x + 1))
export const mapNil = (n: number): number => ma2(ns(n))
const ev = <T extends I>(t: T): number => t.every((x) => x !== undefined) ? 1 : t.some((x) => x === 5) ? 2 : 3
export const everyNil = (n: number): number => ev(ns(n))
