import { far, farDefault } from "./lib.ts"

type N1 = (a: number) => number
type N2 = (a: number, b: number) => number
const count = (...a: readonly number[]): number => a.length
const add = (a: number, i = 10): number => a + i
const seen = (a: number, i?: number): number => (i === undefined ? 100 : a + i)
const tail = (a: number, ...r: readonly number[]): number => a * 10 + r.length
export const kept: N1 = count
export const again = kept
export const keptAdd: N1 = add

const both = (xs: readonly number[]): number => xs[0]! * 1000 + xs[1]!

// A name that is bound once keeps what its function takes, and its calls give it what they are given.
export function own(n: number): number { const f: N1 = (...a: readonly number[]) => a.length + n; return f(1) }
export function widened(n: number): number { const f: N1 = count; const g: N2 = f; return f(n) * 10 + g(n, 2) }
export function withTail(n: number): number { const f: N1 = tail; const g: N2 = f; return f(3) * 1000 + g(3, n) }
export function constant(n: number): number { const g: N2 = again; return kept(5) * 10 + g(5, n) }
export function imported(n: number): number { const g: N2 = far; return far(5) * 10 + g(5, n) }
export function defaultCalled(n: number): number { const f: N1 = (a: number, i = 10) => a + i; return f(n) }
export function optionalCalled(n: number): number { const f: N1 = seen; return f(n) }
export function constantDefault(n: number): number { return keptAdd(n) + farDefault(n) }
export function between(n: number): number { const f: N1 = add; return both([5, n].map((a) => f(a))) }
export function plain(n: number): number { const f: N1 = (a) => a + 1; return both([n, 6].map(f)) }

export function short(n: number): number { const f: N1 = count; const o = { f }; const g = o.f; return g(n) }

// A library function gives it more.
function plus(a: number, i = 10): number { return a + i }
export function declared(n: number): number { const f: N1 = plus; return both([n, 5].map(f)) }
export function parens(n: number): number { const f: N1 = ((a: number, i = 10) => a + i); return both([n, 5].map(f)) }
export function expression(n: number): number { const f: N1 = function (a: number, i = 10) { return a + i }; return both([n, 5].map(f)) }
export function mapDefault(n: number): number { const f: N1 = (a: number, i = 10) => a + i; return both([n, 5].map(f)) }
export function mapConstant(n: number): number { return both([n, 5].map(keptAdd)) }
export function mapImported(n: number): number { return both([n, 5].map(farDefault)) }
export function mapOptional(n: number): number { const f: N1 = seen; const g = f; return both([n, 5].map(g)) }
export function mapDirect(n: number): number { return both([n, 5].map(add)) }
export function flatDefault(n: number): number { const f: (a: number) => readonly number[] = (a: number, i = 9) => [a, i]; const r = [n, 5].flatMap(f); return r[1]! * 10 + r[3]! }
export function filterDefault(n: number): number { const f: (a: number) => boolean = (a: number, i = 0) => i === 1; return [n, 5, 6].filter(f)[0]! }
export function reduceDefault(n: number): number { const f: (s: number, a: number) => number = (s: number, a: number, i = 7) => s + a * i; return [n, 5].reduce(f, 0) }
export function fromRest(n: number): number { const f: N1 = count; return both(Array.from([n, 5], f)) }
export function fromDefault(n: number): number { const f: N1 = add; return both(Array.from([n, 5], f)) }
export function sortRest(n: number): number { const f: N1 = (...a: readonly number[]) => a.length - 3; return [n, 5].sort(f).length }
