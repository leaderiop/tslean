/** T-P6-327: generic functions that call themselves. */

const upTo = (n: number): readonly number[] => n <= 0 ? [] : [n, 7, n]

export function size<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : 1 + size(xs.slice(1)) }
export const ofNumbers = (n: number): number => size(upTo(n))
export const ofTexts = (n: number): number => size(n > 1 ? ["a", "b"] : ["a"])

function written<T>(xs: readonly T[]): number { return xs.length === 0 ? 0 : 1 + written<T>(xs.slice(1)) }
export const typeWritten = (n: number): number => written(upTo(n))

const last = <T>(xs: readonly T[]): T | undefined => xs.length <= 1 ? xs[0] : last(xs.slice(1))
export const lastOf = (n: number): number => last(upTo(n)) ?? -1
export const lastText = (n: number): boolean => last(n > 1 ? ["a", "b"] : ["a"]) === "b"

function mapSum<T>(xs: readonly T[], f: (x: T) => number): number { return xs.length === 0 ? 0 : f(xs[0]!) + mapSum(xs.slice(1), f) }
export const mapped = (n: number): number => mapSum(upTo(n), (x) => x * 2) + mapSum(["a", "bc"], (s) => s.length)

// The two instances call each other.
export function swap<A, B>(a: A, b: B, n: number, f: (a: A) => number, g: (b: B) => number): number {
  return n <= 0 ? f(a) : 1 + swap(b, a, n - 1, g, f)
}
export const swapped = (n: number): number => swap(n, "abcde", n, (x) => x * 100, (s) => s.length)

// The second argument becomes the first: from `<number, string>` the calls reach `<string, string>` and stay there.
function settle<A, B>(a: A, b: B, n: number, f: (a: A) => number, g: (b: B) => number): number {
  return n <= 0 ? f(a) : settle(b, b, n - 1, g, g)
}
export const settled = (n: number): number => settle(n, "abc", n, (x) => x * 100, (s) => s.length)

interface Tree<T> { readonly value: T; readonly kids: readonly Tree<T>[] }
function count<T>(tree: Tree<T>): number { return tree.kids.reduce((n, kid) => n + count(kid), 1) }
const leaf = (n: number): Tree<number> => ({ value: n, kids: [] })
export const inACallback = (n: number): number => count({ value: n, kids: n > 1 ? [leaf(n), { value: 1, kids: [leaf(2)] }] : [leaf(n)] })

function withDefault<T, U = T>(x: T, n: number): number { return n > 0 ? 1 + withDefault(x, n - 1) : 0 }
export const defaulted = (n: number): number => withDefault("a", n)

// `1 | 2` and `number` are one instance: the exchanged call passes any number where the call from outside passes 1 or 2.
function either<A, B>(a: A, b: B, n: number, f: (a: A) => number, g: (b: B) => number): number { return n <= 0 ? f(a) : either(b, a, n - 1, g, f) }
const small = (n: number): 1 | 2 => n > 1 ? 2 : 1
export const narrow = (n: number): number => either(small(n), n * 9, n, (x) => x, (y) => y)
