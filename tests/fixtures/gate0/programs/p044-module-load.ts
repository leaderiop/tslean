// what a module computes when it loads
const base = [3, 1, 2]
export const sorted: readonly number[] = base.sort((a, b) => a - b)
export const firstBase = base[0]
export const names = ["b", "a"] as const
export const joined = names.join("-")
export const byName = new Map(names.map((n, i) => [n, i] as const))
export const total = [1, 2, 3].reduce((a, b) => a + b, 0)
export const now = Date.now()
export const rnd = Math.random()
export const obj = { a: 1, b: { c: 2 } }
export const copy = { ...obj, a: 5 }
export const re = /^a/
export function isA(s: string): boolean { return re.test(s) }
export function nowTwice(): boolean { return now === now }
export function rndSame(): boolean { return rnd === rnd }
export function rndCalls(): boolean { return Math.random() === Math.random() }
export function clock(): boolean { const a = Date.now(); const b = Date.now(); return a === b }
export function firstB(): number | undefined { return firstBase }
export const neg = -0
export const big = 9007199254740993
export const frac = 0.1
export function negz(): boolean { return 1 / neg < 0 }
