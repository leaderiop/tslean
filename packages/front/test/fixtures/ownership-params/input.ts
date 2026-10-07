/**
 * Throw sites of the throw-path rule (T-P0-41, spec 007 §8 R-ThrowPath).
 * Lowered with `keepReceiverMutation`: since T-P0-47 the lowering refuses the
 * parameter writes below for emission (TSL-E313 / TSL-E314); these functions
 * exercise the IR the ownership passes see once T-P3-08 wires them. JavaScript
 * keeps `b.n = 1` when a later call throws; the backward function would drop it.
 */

export type Bag = { n: number; items: number[] }

/** The T-P0-41 probe: `indexOf` on a string cannot throw (ECMA-262 §22.1.3.9 on
 * well-typed operands), so it is not a throw site: accepted by decision. */
export const extAfterMut = (b: Bag, s: string): number => {
  b.n = 1
  return s.indexOf("x")
}

/** `repeat` throws a RangeError for a negative count (§22.1.3.18). */
export const repeatAfterMut = (b: Bag, s: string, k: number): string => {
  b.n = 1
  return s.repeat(k)
}

/** A call through a function value: its body is unknown here. */
export const fnValueAfterMut = (b: Bag, f: () => number): number => {
  b.n = 1
  return f()
}

/** A throwing callee handed to a non-throwing built-in as a function value. */
const check = (x: number): number => {
  if (x < 0) {
    throw "neg"
  }
  return x
}
export const callbackValueAfterMut = (b: Bag, xs: number[]): number[] => {
  b.n = 1
  return xs.map(check)
}

/** The callback body runs once per element: its throw follows the previous
 * element's write, whatever the source order. */
const bump = (b: Bag, x: number): void => {
  b.n = x
}
export const callbackRegion = (b: Bag, xs: number[]): number[] =>
  xs.map((x) => {
    check(x)
    bump(b, x)
    return x
  })

// --- controls -----------------------------------------------------------------

/** The same throwing external BEFORE the first mutation. */
export const repeatBeforeMut = (b: Bag, s: string, k: number): string => {
  const r = s.repeat(k)
  b.n = 1
  return r
}

/** Pure reads after the mutation. */
export const pureReadsAfterMut = (b: Bag, s: string, xs: number[]): number => {
  b.n = 1
  return s.trim().length + Math.max(1, 2) + xs.indexOf(3) + xs.reduce((a, x) => a + x, 0)
}

/** A callback that cannot throw, after the mutation. */
export const safeCallbackAfterMut = (b: Bag, xs: number[]): number[] => {
  b.n = 1
  return xs.map((x) => x + 1)
}

// --- constructors of modelled form after the mutation (T-BLT-11) --------------
//
// `new Map()`, `new Set()`, `new Set(array)` and the copy / entries forms allocate and read
// their argument, and ECMA-262 §24.1.1.1 / §24.2.1.1 gives them no throw path for a well-typed
// argument (the front admits no other argument: an iterator or a string is refused TSL-E205), so a
// constructor after the first mutation is not a throw site. Node agrees: each function below
// returns normally and keeps its write.

export const emptySetAfterMut = (b: Bag): number => {
  b.n = 1
  return new Set<number>().size
}

export const emptyMapAfterMut = (b: Bag): number => {
  b.n = 1
  return new Map<string, number>().size
}

export const setOfArrayAfterMut = (b: Bag, xs: number[]): number => {
  b.n = 1
  return new Set(xs).size
}

export const setCopyAfterMut = (b: Bag, s: ReadonlySet<number>): number => {
  b.n = 1
  return new Set(s).size
}

export const mapCopyAfterMut = (b: Bag, m: ReadonlyMap<string, number>): number => {
  b.n = 1
  return new Map(m).size
}

export const mapEntriesAfterMut = (b: Bag, kvs: [string, number][]): number => {
  b.n = 1
  return new Map(kvs).size
}

/** In a loop: the constructor is in the repeated region, with the mutation. */
export const setInLoopAfterMut = (b: Bag, xs: number[]): number => {
  let total = 0
  for (const x of xs) {
    b.n = x
    total += new Set(xs).size
  }
  return total
}

/** Control: a constructor next to a real throw site is still refused. */
export const setThenRepeatAfterMut = (b: Bag, xs: number[], s: string, k: number): number => {
  b.n = 1
  return new Set(xs).size + s.repeat(k).length
}
