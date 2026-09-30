// T-P2-40: a source local spelled like a name the translator invents (an ANF
// temporary, a loop's state names, a `try` outcome, a dispatch binder, a
// numbered local callee's temporary), and a source local spelled like a name
// the emitted Lean uses unqualified (`none`, `some`, `pure`, `throwJs`, `ε`).
// The spellings are the ones the translator chose BEFORE T-P2-40 (module-wide
// counter, in this file's order), so each function captured its local there.
// Every function is checked against a fresh Node run
// (`packages/translate/test/name-capture.test.ts`).

export interface Pair {
  readonly a: number
  readonly b: number
}

export interface Err {
  readonly _tag: "Err"
  readonly code: number
}

export interface Holder {
  readonly inner: Pair
}

/** An ANF temporary of a numeric operation (`task-probe.ts` holds the
 * task's own `add_1` spelling, first in its module). */
export function tempClash(a: number): number {
  const add_87 = 100
  const b = a + 1
  return add_87 + b
}

/** A local spelled like the loop's state parameter, read in the body. */
export function loopParam(n: number): number {
  const loop_42 = 7
  let i = 0
  let s = 0
  while (i < n) {
    i = i + 1
    s = s + loop_42
  }
  return s
}

/** A local spelled like the loop's final-state binder, read after the loop. */
export function loopState(n: number): number {
  const loop_46_st = 1000
  let i = 0
  while (i < n) {
    i = i + 1
  }
  return loop_46_st + i
}

/** A local spelled like a `for` initialiser's state, read after the loop. */
export function loopInit(n: number): number {
  const loop_37_s0 = 50
  let s = 0
  for (let j = 0; j < n; j = j + 1) {
    s = s + 1
  }
  return loop_37_s0 + s
}

/** A local spelled like the loop's outcome binder, read after the loop. */
export function loopCtl(n: number): number {
  const loop_32_ctl = 3
  let i = 0
  while (i < n) {
    i = i + 1
    if (i > 5) return 99
  }
  return loop_32_ctl
}

/** A local spelled like a narrowed option's temporary. */
export function narrowClash(x: number | undefined): number {
  const x_some_60 = 3
  if (x === undefined) return 0
  return x + x_some_60
}

/** A local spelled like a bound conditional's temporary. */
export function condClash(a: number): number {
  const cond_13 = 1
  const r = a > 0 ? a + 10 : 0
  return r + cond_13
}

/** A local spelled like a bound `&&`'s temporary. */
export function andClash(a: number): boolean {
  const and_4 = true
  const r = a > 0 && a + 1 > 2
  return r === and_4
}

/** A local spelled like a `try` outcome. */
export function tryClash(a: number): number {
  const try_93 = 5
  try {
    if (a > 0) return 1
  } catch {
    return 2
  }
  return try_93
}

/** A local spelled like the temporary of a numbered local callee (`g#2`). */
export function calleeClash(a: number): number {
  const g = (x: number): number => x + 1
  const first = g(a)
  {
    const g = (x: number): number => x * 10
    const g_2_8 = 4
    return first + g(a) + g_2_8
  }
}

/** A local named `none`, the emitted absent value. */
export function noneLocal(a: number): number | undefined {
  const none: number | undefined = a > 0 ? a : undefined
  if (a > 5) return undefined
  return none
}

/** A local named `pure`. */
export function pureLocal(a: number): number {
  const pure = a + 1
  const r = a > 0 ? a * 2 : 0
  return pure * 2 + r
}

/** A local named `some`. */
export function someLocal(a: number): number | undefined {
  const some = a * 3
  if (a > 100) return undefined
  return some
}

/** A local named `throwJs`. */
export function throwJsLocal(a: number): number {
  const throwJs = (x: number): number => x + 1
  if (a < 0) throw { _tag: "Err", code: a } as Err
  return throwJs(a)
}

/** A local named `ε` (the error-type binder of a generic definition). */
export function epsilonLocal(n: number): number {
  const ε = 2
  let i = 0
  let s = 0
  while (i < n) {
    i = i + 1
    s = s + ε
  }
  return s
}

/** A local spelled like the temporary of a number-to-string conversion. */
export function strClash(n: number): string {
  const str_86 = "k"
  const t = "v" + n
  return t + str_86
}

/** A local spelled like an index read's temporary. */
export function idxClash(xs: readonly number[], d: number): number {
  const idx_30 = 10
  const v = xs[0] ?? d
  return v + idx_30
}

/** A local spelled like a bound `??`'s temporary. */
export function nullishClash(x: number | undefined, a: number): number {
  const nullish_65 = 6
  const r = x ?? a + 1
  return r + nullish_65
}

/** A local spelled like a bound `||`'s temporary. */
export function orClash(a: number): boolean {
  const or_70 = false
  const r = a > 0 || a + 1 > 2
  return r === or_70
}

/** A local spelled like an optional-number comparison's temporaries. */
export function eqClash(x: number | undefined, y: number): boolean {
  const eq_19 = false
  const eqx_20 = 1
  const r = x === y
  return r === eq_19 || eqx_20 > 5
}

/** A local spelled like a library call's temporary. */
export function mapClash(xs: readonly number[]): number {
  const mapM_51 = 100
  const ys = xs.map((x) => x + 1)
  return ys.length + mapM_51
}

/** Locals spelled like a merged object literal's temporaries (its bound
 * conditional, and the `let` of a spread read inside the literal). */
export function mergeClash(h: Holder, k: number): number {
  const merge_57 = 1000
  const spread_53 = 5
  const o: Pair = { ...h.inner, ...(k > 0 ? { a: spread_53 } : {}), b: k + 1 }
  return o.a + o.b + merge_57
}

/** Locals spelled like a labelled `for…of` loop's list names, read in the body. */
export function forOfClash(xs: readonly number[], ys: readonly number[]): number {
  const loop_24_rest = 1
  const loop_24_xs = 2
  let s = 0
  outer: for (const x of xs) {
    for (const y of ys) {
      if (y > 100) continue outer
      s = s + x * y + loop_24_rest + loop_24_xs
    }
  }
  return s
}

/** A local spelled like the dispatch binder of a `return` out of a loop (its
 * scope is the `match` arm, which holds no source code: never captured). */
export function retClash(n: number): number {
  const ret_82 = 8
  let i = 0
  while (i < n) {
    i = i + 1
    if (i > 3) return i * 100
  }
  return ret_82 + i
}
