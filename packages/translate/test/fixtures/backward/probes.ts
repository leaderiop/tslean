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
export interface Pair {
  l: Inner
  r: Inner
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

/** Row 21: a lambda that throws is built BEFORE a later write to the mutated parameter and called after it: JavaScript throws with
 * `c.n === 5`, but a Lean closure carries the post-state at its creation (`c.n === 0`): refused (TSL-E500). */
export function lamLate(c: Counter): number {
  const f = (): number => {
    throw "z"
  }
  c.n = c.n + 5
  return f()
}

/** Row 21, through a lambda that calls a throwing forward function (`lift`): the same refusal. */
export function lamLate2(c: Counter): number {
  const f = (): number => fail()
  c.n = c.n + 5
  return f()
}

/** Row 21, a write in a loop that also builds the lambda: the second iteration's write reaches a lambda built in the first. */
export function lamLoop(c: Counter): number {
  let i = 0
  while (i < 3) {
    const f = (): number => {
      throw "w"
    }
    c.n = c.n + 1
    if (c.n === 2) {
      return f()
    }
    i = i + 1
  }
  return 0
}

/** Row 21, a lambda built in one iteration and called after the next iteration's write (no write follows its creation in the body). */
export function lamCarry(c: Counter): number {
  let g = (): number => 0
  let i = 0
  while (i < 3) {
    c.n = c.n + 1
    if (i === 1) {
      return g()
    }
    g = (): number => {
      throw "w"
    }
    i = i + 1
  }
  return 0
}

/** Row 21, the write is inside the lambda: it happens when the lambda is called, after the post-state was captured. */
export function lamInside(c: Counter): number {
  const f = (): number => {
    c.n = c.n + 1
    throw "q"
  }
  return f()
}

/** Row 21, a lambda whose body calls a BACKWARD function (settled, then rethrown with the caller's post-state). */
export function lamBackward(c: Counter): number {
  const f = (): number => {
    bumpThenThrow({ n: 0 })
    return 0
  }
  c.n = c.n + 5
  return f()
}

/** Row 21, a lambda stored by one branch of an `if` and called after a write that follows the `if`. */
export function lamBranchThen(c: Counter): number {
  let g = (): number => 0
  if (c.n >= 0) {
    g = (): number => {
      throw "z"
    }
  }
  c.n = c.n + 5
  return g()
}
export function lamBranchElse(c: Counter): number {
  let g = (): number => 0
  if (c.n < 0) {
    c.n = 0
  } else {
    g = (): number => {
      throw "z"
    }
  }
  c.n = c.n + 5
  return g()
}

/** Row 21, a lambda stored in a `switch` case and called after a write that follows the `switch`. */
export function lamSwitch(c: Counter): number {
  let g = (): number => 0
  switch (c.n) {
    case 0:
      g = (): number => {
        throw "z"
      }
      break
    default:
      break
  }
  c.n = c.n + 5
  return g()
}

/** Row 22, in a branch: built after the branch's own write, with nothing written after it. */
export function lamIfAfter(c: Counter): number {
  if (c.n >= 0) {
    c.n = c.n + 1
    const f = (): number => fail()
    return f()
  }
  return 0
}

/** Row 22: a throwing lambda built AFTER the last write is exact (`lift` inside it carries the post-state at creation). */
export function lamAfter(c: Counter): number {
  c.n = c.n + 5
  c.n = c.n + 1
  const f = (): number => fail()
  return f()
}

/** Row 23: a lambda that cannot throw captures no post-state: a later write is fine. */
export function lamPureLate(c: Counter): number {
  const f = (): number => 5
  c.n = c.n + 1
  return f() + c.n
}

/** Row 24: a lambda's `return` is its own, not the backward function's. */
export function lambdaRet(c: Counter): number {
  c.n = c.n + 1
  const f = (): number => {
    return 5
  }
  return f() + c.n
}

/** Row 25: `return;` in a backward function whose result is optional is `none`, with the post-state. */
export function optRet(c: Counter): number | undefined {
  c.n = c.n + 1
  return
}

/** Row 26: a backward call in a loop CONDITION carries its write-back from one iteration to the next. */
export function whileCond(): number {
  const c: Counter = { n: 0 }
  let i = 0
  while (bump(c) < 4) {
    i = i + 1
  }
  return c.n * 100 + i
}

/** Row 27: a backward call in a `let` initialiser inside a loop body carries its write-back too. */
export function loopLet(): number {
  const c: Counter = { n: 0 }
  let s = 0
  let i = 0
  while (i < 3) {
    const r = bump(c)
    s = s + r
    i = i + 1
  }
  return s * 100 + c.n
}

/** Row 28: one local at two mutated positions: both updates reach the one object (11), but two write-backs would overwrite
 * one another (10): refused (TSL-E500). */
export function twoWrites(a: Counter, b: Counter): void {
  a.n = a.n + 1
  b.n = b.n + 10
}
export function alias(): number {
  const c: Counter = { n: 0 }
  twoWrites(c, c)
  return c.n
}

/** Row 28, the overlapping pair is not the first one (positions 1 and 3 of three). */
export function threeWrites(a: Counter, b: Counter, d: Counter): void {
  a.n = a.n + 1
  b.n = b.n + 10
  d.n = d.n + 100
}
export function alias3(): number {
  const c: Counter = { n: 0 }
  const e: Counter = { n: 0 }
  threeWrites(c, e, c)
  return c.n
}

/** Row 28, a place inside another (`o` and `o.inner`): refused too. */
export function twoPlaces(o: Outer, i: Inner): void {
  o.inner.v = o.inner.v + 1
  i.v = i.v + 10
}
export function nested(): number {
  const o: Outer = { inner: { v: 0 } }
  twoPlaces(o, o.inner)
  return o.inner.v
}

/** Row 28, control: two DISJOINT places of one local are fine. */
export function setTwoInner(a: Inner, b: Inner): void {
  a.v = 1
  b.v = 2
}
export function usePair(): number {
  const p: Pair = { l: { v: 0 }, r: { v: 0 } }
  setTwoInner(p.l, p.r)
  return p.l.v * 10 + p.r.v
}

/** Row 19, a lambda PARAMETER: JavaScript updates the object the lambda's caller passed; Lean would update the lambda's own copy. */
export function lamParamBump(): number {
  const c: Counter = { n: 0 }
  const f = (x: Counter): number => bump(x)
  f(c)
  return c.n
}

/** Row 30: the mutated parameters are not the first, and not adjacent; the write-backs follow the callee's parameter positions. */
export function mix(a: Counter, x: number, b: Counter): number {
  a.n = a.n + x
  b.n = b.n + x * 100
  return 7
}
export function useMix(): number {
  const p: Counter = { n: 1 }
  const q: Counter = { n: 2 }
  mix(q, 5, p)
  return p.n * 1000 + q.n
}
/** Row 30, only the SECOND parameter is mutated: the first argument is never written back. */
export function onlyB(a: Counter, b: Counter): void {
  a.n = a.n + 0
  b.n = 99
}
export function useOnlyB(): number {
  const p: Counter = { n: 1 }
  const q: Counter = { n: 2 }
  onlyB(p, q)
  return p.n * 1000 + q.n
}

/** Row 31: the write is a CALL of a backward function (a write-back), after the lambda that can throw is built. */
export function lamBumpLate(c: Counter): number {
  const f = (): number => {
    throw "z"
  }
  bump(c)
  return f()
}

/** Row 32: a write to a local that is NOT a mutated parameter after the lambda is built does not refuse it. */
export function lamLocalWrite(c: Counter): number {
  c.n = c.n + 1
  const f = (): number => {
    throw "z"
  }
  let i = 0
  i = i + 1
  return f() + i
}
