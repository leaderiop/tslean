/** T-P6-327: generic functions that call themselves. */
export function size<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : 1 + size(xs.slice(1)) }
export const sizes = (a: readonly number[], b: readonly string[]): number => size(a) + size(b)

export function swap<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : 1 + swap(b, a, n - 1) }
export const swapped = (n: number): number => swap(n, "a", n)

export function settle<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : settle<B, B>(b, b, n - 1) }
export const settled = (n: number): number => settle(n, "a", n)

export function kept<T>(x: T, n: number): number { return n <= 0 ? 0 : kept("a", n - 1) }
export const keeps = (n: number): number => kept(n, n)

export function deeper<T>(x: T, n: number): number { return n <= 0 ? 0 : 1 + deeper([x], n - 1) }
export const deep = (n: number): number => deeper(n, n)

export function wider<T>(x: T, n: number): number { return n <= 0 ? 0 : wider<[T, T, T, T, T, T, T, T]>([x, x, x, x, x, x, x, x], n - 1) }
export const wide = (n: number): number => wider(n, n)

// Four arguments have 24 orders, of which these two exchanges reach every one.
export function orders<A, B, C, D>(a: A, b: B, c: C, d: D, n: number): number { return n <= 0 ? 0 : n > 5 ? orders(b, a, c, d, n - 1) : orders(b, c, d, a, n - 1) }
export const ordered = (n: number): number => orders(n, "a", true, null, n)

export function onlyItself<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : onlyItself(xs.slice(1)) }

export function ping<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : pong(xs.slice(1)) }
export function pong<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : ping(xs.slice(1)) }
export const pings = (xs: readonly number[]): number => ping(xs)

type Kind<T> = T extends string ? "text" : "other"
export function same<A, B>(a: A, b: B, kind: Kind<A>, n: number): number { return n <= 0 ? 0 : same(a, b, kind, n - 1) }
export const sameKind = (n: number): number => same(n, "a", "other", n)
export function other<A, B>(a: A, b: B, kindA: Kind<A>, kindB: Kind<B>, n: number): number { return n <= 0 ? 0 : other(b, a, kindB, kindA, n - 1) }
export const otherKind = (n: number): number => other(n, "a", "other", "text", n)
export const otherKindToo = (n: number): number => other("a", n, "text", "other", n)

export function clash<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : clash(b, a, n - 1) }
export const clash__str_num = 1
export const clashes = (n: number): number => clash(n, "a", n)
