// T-P2-32: every loop shape the translator emits, run by Node and by the
// emitted Lean (packages/translate/test/loops.test.ts compares them).

export interface Zero {
  readonly _tag: "Zero"
}

/** Throws on 0 (a thrown record inside loops and `try`). */
export const guard = (i: number): number => {
  if (i === 0) {
    throw { _tag: "Zero" } as Zero
  }
  return i
}

/** while: the test before every iteration. */
export const sumBelow = (n: number): number => {
  let s = 0
  let i = 0
  while (i < n) {
    s = s + i
    i = i + 1
  }
  return s
}

/** for with a declaration initialiser and an update; the initialiser's `i`
 * is scoped to the loop (a second loop declares its own). */
export const forTwice = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    s += i
  }
  for (let i = 0; i < n; i = i + 1) {
    s += 2 * i
  }
  return s
}

/** for with an expression initialiser and no declaration. */
export const forNoDecl = (n: number): number => {
  let i = 100
  for (i = 0; i < n; i = i + 3) {}
  return i
}

/** do…while runs once before its test. */
export const doOnce = (n: number): number => {
  let k = n
  do {
    k = k + 1
  } while (k < 0)
  return k
}

/** do…while: `continue` goes to the test. */
export const doContinue = (n: number): number => {
  let k = 0
  let s = 0
  do {
    k = k + 1
    if (k < 3) continue
    s = s + k
  } while (k < n)
  return s
}

/** break and continue; `continue` runs the update. */
export const breakContinue = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    if (i === 2) continue
    if (i === 5) break
    s = s + i
  }
  return s
}

/** A labelled break leaves the outer loop from the inner one. */
export const labelled = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i = i + 1) {
    for (let j = 0; j < n; j = j + 1) {
      if (j > i) break
      if (i + j > 6) break outer
      s = s + 1
    }
  }
  return s
}

/** An early return from inside `while (true)`. */
export const firstAbove = (x: number, limit: number): number => {
  while (true) {
    if (x > limit) return x
    x = x * 2
  }
}

/** A throw from inside a loop propagates (the loop's state is dropped). */
export const firstZeroAt = (xs: readonly number[]): number => {
  let s = 0
  for (const x of xs) {
    s = s + guard(x)
  }
  return s
}

/** A loop-scoped `const` is fresh per iteration; a callback captures it. */
export const closures = (n: number): number => {
  let total = 0
  for (let i = 0; i < n; i = i + 1) {
    const k = i * 10
    total = total + [1, 2].map((x) => x + k).reduce((a, b) => a + b, 0)
  }
  return total
}

/** A callback capturing the loop variable itself sees its iteration's value
 * (JS: a fresh binding per iteration, ECMA-262 §14.7.4.4). */
export const closureOverIndex = (n: number): number => {
  let total = 0
  for (let i = 0; i < n; i = i + 1) {
    total = total + [1, 2].map((x) => x + i).reduce((a, b) => a + b, 0)
  }
  return total
}

/** NaN makes a numeric test false; a fraction makes it a model failure. */
export const countUp = (a: number, b: number): number => {
  let c = 0
  while (a < b && c < 3) {
    a = a + 1
    c = c + 1
  }
  return c
}

/** The right operand of `&&` in a loop test runs only when the left holds:
 * at i = 1, `i / 2 < 2` compares a fraction (a model failure) — reached for
 * n = 3, skipped for n = 1. */
export const shortCircuit = (n: number): number => {
  let i = 0
  while (i < n && i / 2 < 2) {
    i = i + 1
  }
  return i
}

/** `break` in a switch case leaves the switch, not the loop; an early one
 * skips the rest of the case. */
export const switchInLoop = (n: number, flag: boolean): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    switch (i) {
      case 1:
        s = s + 10
        break
      case 2:
        if (flag) break
        s = s + 20
        break
      default:
        s = s + 1
    }
  }
  return s
}

/** for…of with continue, break and return. */
export const scan = (xs: readonly number[]): number => {
  let s = 0
  for (const x of xs) {
    if (x < 0) continue
    if (x > 100) return -1
    if (x === 50) break
    s = s + x
  }
  return s
}

/** A labelled break out of a for…of from a nested while. */
export const nestedOf = (xs: readonly number[]): number => {
  let s = 0
  outer: for (const x of xs) {
    let j = 0
    while (j < x) {
      if (s === 7) break outer
      j = j + 1
      s = s + 1
    }
  }
  return s
}

/** `try` inside a loop: break, continue and return leave the `try`. */
export const tryInLoop = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    try {
      if (i === 6) break
      if (i === n - 1 && n < 6) return s * 100
      guard(i)
    } catch {
      continue
    }
    s = s + i
  }
  return s
}

/** `finally` runs after a return; its throw replaces the outcome. */
export const finallyThrows = (n: number): number => {
  try {
    return guard(n)
  } finally {
    guard(n - 1)
  }
}

/** A parameter reassigned in a loop is a local. */
export const halvings = (n: number): number => {
  let c = 0
  while (n > 1) {
    n = Math.floor(n / 2)
    c = c + 1
  }
  return c
}

/** A loop inside a callback (a lambda frame of its own). */
export const counts = (xs: readonly number[]): readonly number[] =>
  xs.map((x) => {
    let c = 0
    while (c < x) {
      c = c + 1
    }
    return c
  })

/** Recursion from inside a loop body (`partial_fixpoint` through
 * `Loop.run`): 2^n. */
export const pow2 = (n: number): number => {
  let s = 1
  for (let i = 0; i < n; i = i + 1) {
    s = s + pow2(i)
  }
  return s
}

/** A body `let` shadowing an outer local stays per iteration. */
export const shadow = (n: number): number => {
  let t = 1
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    let t = i
    t = t + 1
    s = s + t
  }
  return s + t
}

/** Value semantics across iterations: a rebinding in a loop (the ownership
 * rules refuse an in-place update such as `xs.push(i)`, TSL-E313), and a
 * for…of whose body rebinds its array iterates the original array (JS: the
 * iterator holds the old array object). */
export const rebind = (n: number): readonly number[] => {
  let xs: readonly number[] = []
  for (let i = 0; i < n; i = i + 1) {
    xs = [...xs, i]
  }
  for (const x of xs) {
    xs = [...xs, x * 10]
  }
  return xs
}

/** Never leaves: diverges in JS; `none` in the model (the oracle times out). */
export const forever = (n: number): number => {
  let i = n
  while (i === i) {
    i = i
  }
  return i
}

export interface Err {
  readonly _tag: "Err"
  readonly code: number
}

/** Throws a record carrying `n` when `n > 0`. */
export const failWith = (n: number): number => {
  if (n > 0) {
    throw { _tag: "Err", code: n } as Err
  }
  return 0
}

/** `catch { … }` without a binding: the handler reads the user's local `e`,
 * not the thrown value (reviewer finding: the handler's binder was named `e`
 * and shadowed it, so `catchShadow(5)` returned 5). */
export const catchShadow = (n: number): number => {
  const e: Err = { _tag: "Err", code: -1 }
  try {
    failWith(n)
  } catch {
    return e.code
  }
  return 0
}

// --- T-P0-52: `for` updates, `++`/`--`, compound assignment, labels ---------

/** The crash shape: a compound assignment in the `for` update (it threw
 * `node.getStart is not a function` and ended the whole extraction). */
export const forPlusEq = (n: number): number => {
  for (let i = 0; i < 3; i += 1) {
    if (i === 1) return n
  }
  return 1
}

/** The most common loop: `i++` in the update, `s += i` in the body. */
export const sumUpTo = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i++) {
    s += i
  }
  return s
}

/** `i--` and `--k`/`++k` as statements, prefix updates in the update. */
export const countDown = (n: number): number => {
  let k = 0
  for (let i = n; i > 0; i--) {
    ++k
    k++
    --k
  }
  let j = 0
  for (; j < 3; ++j) {
    k += 10
  }
  return k + j
}

/** A comma list in the head (`i++, j--`). */
export const meet = (n: number): number => {
  let steps = 0
  for (let i = 0, j = n; i < j; i++, j--) {
    steps++
  }
  return steps
}

/** `*=`, `-=`, `/=`, `%=`: a fraction stays a fraction, NaN stays NaN. */
export const compound = (x: number): number => {
  let y = x
  y *= 3
  y -= 1
  y %= 7
  y /= 2
  return y
}

/** `++` on a fraction, NaN or an infinity is the addition (ToNumeric of a
 * number is the number itself). */
export const bump = (x: number): number => {
  let y = x
  y++
  return y
}

/** `continue outer` from a nested loop (TSL-E237 before). */
export const skipRows = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j > i) continue outer
      s += j
    }
    s += 100
  }
  return s
}

/** The label stack: a labelled `while` holding a `for`, then `continue outer`
 * at the `while` level (TSL-E237 although `outer` was the innermost loop). */
export const labelStack = (n: number): number => {
  let i = 0
  let s = 0
  outer: while (i < n) {
    i++
    for (let j = 0; j < 2; j++) {
      s += j
    }
    if (i % 2 === 0) continue outer
    s += 10
  }
  return s
}

/** `continue outer` out of a `for…of` nested in a labelled `for…of`. */
export const firstPairs = (xs: readonly number[]): number => {
  let hits = 0
  outer: for (const x of xs) {
    for (const y of xs) {
      if (x + y === 5) {
        hits++
        continue outer
      }
    }
    hits += 100
  }
  return hits
}

/** Switch cases ending in `continue`, `break outer`, `continue outer` and
 * `throw` cannot fall through (TSL-E235 before). */
export const caseJumps = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      switch (j) {
        case 0:
          s += 1
          continue
        case 1:
          if (i === 3) break outer
          s += 10
          continue outer
        default:
          s += 1000
          break
      }
    }
  }
  return s
}

/** A `throw` ends a case; a `break` ends one outside any loop. */
export const caseThrow = (k: number): number => {
  let r = 0
  switch (k) {
    case 0:
      throw { _tag: "Zero" } as Zero
    case 1:
      r = 10
      break
    default:
      r = k
  }
  return r
}
