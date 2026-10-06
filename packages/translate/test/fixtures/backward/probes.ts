/** The TypeScript sources of the backward-mode probes (T-OUT-03, ADR-EL-012, spec 007 §4 R-UniqueParam, §8 R-ThrowPath).
 *
 * `packages/translate/test/backward-mode.test.ts` runs these under Node and compares what they observe with what the
 * translation of the same functions computes in the real Lean compiler. The front end does not yet admit a function
 * that writes its parameter (T-P3-10, T-P0-48, T-P2-31), so the test builds the TSIR of each function by hand, with the
 * ownership facts the front end will produce: one function per probe row, in the same order. */

export interface Counter {
  n: number
}
export interface Inner {
  v: number
}
export interface Outer {
  inner: Inner
}

/** Row 1: a mutated parameter is returned with the result; the caller rebinds it. */
export function bump(c: Counter): number {
  c.n = c.n + 1
  return c.n
}
export function useBump(): number {
  const c: Counter = { n: 41 }
  const r = bump(c)
  return c.n + r
}

/** Row 2: a write below a field chain; the caller reads it back through its own field chain. */
export function setInner(o: Outer): void {
  o.inner.v = 7
}
export function useSetInner(): number {
  const o: Outer = { inner: { v: 1 } }
  setInner(o)
  return o.inner.v
}

/** Row 2, through a field chain at the call: the argument is `o.inner`, a place below a local, so the write-back is a record update of `o`. */
export function setV(i: Inner): void {
  i.v = 7
}
export function useSetV(): number {
  const o: Outer = { inner: { v: 1 } }
  setV(o.inner)
  return o.inner.v
}

/** Row 3: two mutated parameters, the result ignored by the caller. */
export function setBoth(a: Counter, b: Counter): number {
  a.n = 10
  b.n = 20
  return 0
}
export function useSetBoth(): number {
  const a: Counter = { n: 1 }
  const b: Counter = { n: 2 }
  setBoth(a, b)
  return a.n * 100 + b.n
}

/** Row 4: the argument is a fresh allocation, so there is nothing to write back. */
export function useFresh(): number {
  return bump({ n: 1 })
}

/** Row 5: a throw after a mutation; the caller is a backward function, so the post-state travels on. */
export function bumpThenThrow(c: Counter): void {
  c.n = c.n + 1
  throw "x"
}
export function outer(c: Counter): void {
  bumpThenThrow(c)
}

/** Row 6: a throw from a FORWARD callee inside a backward function, after a mutation. */
export function fail(): number {
  throw "y"
}
export function bumpThenFail(c: Counter): number {
  c.n = c.n + 5
  return fail()
}

/** Row 7: a mutation inside a loop, then a throw from the loop body. */
export function loopThrow(c: Counter): void {
  let i = 0
  while (i < 10) {
    c.n = c.n + 1
    if (c.n === 3) {
      throw "stop"
    }
    i = i + 1
  }
}

/** Row 8: a backward callee calling another backward callee with its own parameter. */
export function twice(c: Counter): number {
  bump(c)
  bump(c)
  return c.n
}
export function useTwice(): number {
  const c: Counter = { n: 5 }
  const r = twice(c)
  return c.n * 100 + r
}

/** Row 9: the same write as `bump`, but the parameter is not proven uniquely owned. */
export function bumpShared(c: Counter): number {
  c.n = c.n + 1
  return c.n
}

/** Row 10: the same write, but the parameter escapes. */
export function bumpEscaping(c: Counter): number {
  c.n = c.n + 1
  return c.n
}

/** Row 11: a write into an element of a mutated array parameter. */
export function setElement(xs: number[], i: number, v: number): void {
  xs[i] = v
}

/** Row 12: the write-back target is declared outside an enclosing `try`. */
export function useTry(): number {
  const c: Counter = { n: 0 }
  try {
    bumpThenThrow(c)
  } catch (e) {
    return c.n
  }
  return -1
}

/** Row 13: a `try` inside a backward function (the caught value is the `E` component; `return` leaves with the post-state). */
export function guarded(c: Counter): number {
  c.n = c.n + 1
  try {
    fail()
  } catch (e) {
    return 9
  }
  return 0
}

/** Row 14: a `return` from inside a loop leaves the backward function with the post-state at that point. */
export function returnFromLoop(c: Counter): number {
  while (true) {
    c.n = c.n + 1
    if (c.n === 4) {
      return c.n
    }
  }
}

/** Row 15: a forward caller lets a backward callee's throw through; its own result never exists. */
export function useThrow(): number {
  const c: Counter = { n: 0 }
  bumpThenThrow(c)
  return c.n
}

/** Row 16: a forward function that passes its OWN parameter at a mutated position without being a backward function. */
export function passThrough(c: Counter): number {
  return bump(c)
}

/** Row 17: a recursive backward function: the call settles through the `partial_fixpoint`. */
export function countdown(c: Counter): void {
  if (c.n > 0) {
    c.n = c.n - 1
    countdown(c)
  }
}

/** Row 18: a lambda inside a backward function: its throw carries the post-state its function has where the lambda is built. */
export function lambdaThrow(c: Counter): number {
  c.n = c.n + 1
  const f = (): number => {
    throw "z"
  }
  return f()
}

/** Row 19: a call of a backward function inside a lambda would write back to a local of the enclosing scope. */
export function lambdaWriteBack(): number {
  const c: Counter = { n: 0 }
  const f = (): number => bump(c)
  return f()
}
