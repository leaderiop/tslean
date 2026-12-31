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

// `C` is the first argument of the call, which is the second of the function that makes it.
export function turned<A, B, C = A>(a: A, b: B, n: number): number { return n <= 0 ? 0 : turned(b, a, n - 1) }
export const turns = (n: number): number => turned(n, "a", n)

export function walked<T>(xs: readonly T[], n: number): number { return n <= 0 ? 1 : [1, 2].reduce((sum, k) => sum + k + walked(xs, n - 1), 0) }
export const walks = (xs: readonly number[]): number => walked(xs, 2)

// Eight calls from outside, and eight exchanged ones: as many instances as there can be.
export function sixteen<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : sixteen(b, a, n - 1) }
export const all = (n: number, s: string, b: boolean): number =>
  sixteen(n, s, 1) + sixteen(n, b, 1) + sixteen(n, null, 1) + sixteen(n, undefined, 1) + sixteen(s, b, 1) + sixteen(s, null, 1) + sixteen(s, undefined, 1) + sixteen(b, null, 1)

// The two calls are of one instance. The one it calls gets any number, though the second call here passes 1 or 2.
export function numbers<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : numbers(b, a, n - 1) }
export const anyNumber = (n: number, few: 1 | 2): number => numbers(n, "a", 1) + numbers(few, "a", 1)

// The first parameter is passed on as it is, to another instance. That one gets what each caller of the first passes, in either order of the callers.
export function onward<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : onward<A, string>(a, "x", n - 1) }
export const onwardFew = (a: 1 | 2, n: number): number => onward(a, true, n)
export const onwardAny = (a: number, n: number): number => onward(a, true, n)
export function onwardToo<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : onwardToo<A, string>(a, "x", n - 1) }
export const onwardTooAny = (a: number, n: number): number => onwardToo(a, true, n)
export const onwardTooFew = (a: 1 | 2, n: number): number => onwardToo(a, true, n)
export function onlyFew<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : onlyFew<A, string>(a, "x", n - 1) }
export const onlyFewCalls = (a: 1 | 2, n: number): number => onlyFew(a, true, n)
