// T-P6-19: destructuring `const`/`let` declarations. Each entry point takes numbers (or an array of numbers) and is run
// in Node and, translated, in the real Lean compiler (destructuring-declarations.test.ts).

export interface Point {
  readonly x: number
  readonly y: number
  readonly inner: { readonly r: number }
  readonly opt?: number
  readonly "quoted-key": number
}

const pairOf = (a: number, b: number): number[] => [a, b]

/** Throws for a negative argument; the destructuring of its result runs it once. */
const throwing = (n: number): [number, number] => {
  if (n < 0) throw 7
  return [n, n + 1]
}

/** A tuple pattern. */
export function tuplePair(a: number, b: number): number {
  const t: [number, number] = [a, b * 2]
  const [x, y] = t
  return x * 100 + y
}

/** An array pattern over a call result: each name is `T | undefined` (noUncheckedIndexedAccess). */
export function arrayPair(a: number, b: number): number {
  const [x, y] = pairOf(a, b)
  return (x ?? 0) - (y ?? 0)
}

/** A hole advances the index; past the end the element is `undefined`. */
export function holes(xs: number[]): number {
  const [a, , c] = xs
  return (a ?? -1) * 10 + (c ?? -1)
}

/** A leading hole and a single element. */
export function secondOnly(xs: number[]): number | undefined {
  const [, b] = xs
  return b
}

/** An object pattern: a shorthand, a renamed key, a nested pattern, an optional field and a quoted key. */
export function objectPattern(a: number, b: number): number {
  const p: Point = { x: a, y: b, inner: { r: a - b }, "quoted-key": 5 }
  const { x, y: z, inner: { r }, opt, "quoted-key": q } = p
  return x * 1000 + z * 100 + r * 10 + (opt ?? q)
}

/** A nested array pattern inside a tuple. */
export function nestedTuple(a: number, b: number): number {
  const m: [[number, number], number] = [[a, b], a + b]
  const [[u, v], w] = m
  return u * 100 + v * 10 + w
}

/** An object pattern inside an array pattern. */
export function objectInTuple(a: number): number {
  const t: [{ readonly k: number }, number] = [{ k: a }, 3]
  const [{ k }, n] = t
  return k * n
}

/** A `let` pattern: the names are mutable. */
export function letPattern(a: number, b: number): number {
  let [x, y] = [a, b] as [number, number]
  x = x + y
  y = y * 2
  return x * 100 + y
}

/** The initializer runs once: a throw propagates, a result is read twice through the temp. */
export function throwsOnce(n: number): number {
  const [a, b] = throwing(n)
  return a + b
}

/** A source local named like the synthesized temp does not collide with it. */
export function shadowTemp(a: number): number {
  const pat = 7
  const [x] = [a, a] as [number, number]
  return pat * 10 + x
}

/** Two patterns in one declaration list, in order. */
export function twoPatterns(a: number, b: number): number {
  const [x] = [a] as [number], { y } = { y: b }
  return x - y
}

/** A nested `let` pattern: the names bound through the inner patterns are mutable too. */
export function letNested(a: number, b: number): number {
  const m: [[number, number], { readonly k: number }] = [[a, b], { k: a + b }]
  let [[x, y], { k }] = m
  x = x + k
  y = y * 2
  k = k - 1
  return x * 100 + y * 10 + k
}

/** A destructuring `for` initialiser: the temp and the `let` names live in the loop's state. */
export function forPattern(a: number, b: number): number {
  let s = 0
  for (let [i, n] = [a, b] as [number, number]; i < n; i++) {
    s = s * 2 + i
    n = n - 1
  }
  return s
}
