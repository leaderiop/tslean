// T-P2-33: a `try` statement that assigns locals declared outside it, run by
// Node and by the emitted Lean (packages/translate/test/loops.test.ts compares
// them). Every function observes the value a local had when a throw left the
// block that assigned it.

export interface Zero {
  readonly _tag: "Zero"
}

/** Throws on 0. */
export const guard = (i: number): number => {
  if (i === 0) {
    throw { _tag: "Zero" } as Zero
  }
  return i
}

/** The task's example: assigned in the body and in the handler. */
export const assignBoth = (n: number): number => {
  let r = 0
  try {
    r = guard(n)
  } catch {
    r = -1
  }
  return r
}

/** An assignment before the throw reaches the handler. */
export const beforeThrow = (n: number): number => {
  let r = 0
  try {
    r = 1
    guard(n)
    r = 2
  } catch {
    return r
  }
  return r
}

/** The handler reads and assigns; two carried locals; a block that ends in a throw. */
export const inHandler = (n: number): number => {
  let r = 10
  let q = 0
  try {
    q = n
    if (n > 5) {
      throw { _tag: "Zero" } as Zero
    }
    guard(n - 1)
  } catch {
    r = r + q
  }
  return r * 100 + q
}

/** `finally` sees the state the body reached, its writes survive the `try`, and a
 * nested carrying `try` hands the state reached at a throw to the enclosing handler. */
export const inFinally = (n: number): number => {
  let r = 0
  try {
    try {
      r = 1
      guard(n)
      r = 2
    } finally {
      r = r * 10
    }
  } catch {
    return r + 1000
  }
  return r
}

/** A `try` in a loop carries the loop's state; the handler rethrows after a write. */
export const inLoop = (xs: readonly number[]): number => {
  let total = 0
  let errors = 0
  for (const x of xs) {
    try {
      total = total + guard(x)
    } catch {
      errors = errors + 1
      if (errors > 1) {
        throw { _tag: "Zero" } as Zero
      }
    }
  }
  return total * 10 + errors
}

/** A Lean `for` inside the `try` keeps its writes on the throw path. */
export const forOfInTry = (xs: readonly number[]): number => {
  let total = 0
  try {
    for (const x of xs) {
      total = total + guard(x)
    }
  } catch {
    return -total
  }
  return total
}

/** A reassigned parameter; a `return` from the body; a jump out of the handler of a `try` in a `while` loop. */
export const paramInTry = (n: number): number => {
  let k = 0
  while (k < 3) {
    k = k + 1
    try {
      n = guard(n - 1)
      if (n > 10) return n
    } catch {
      n = 100
      break
    }
  }
  return n * 10 + k
}

/** A record local replaced inside the `try`: the throw path carries the record. */
export const fieldInTry = (n: number): number => {
  let p = { a: 0, b: 0 }
  try {
    p = { a: n, b: p.b }
    guard(n)
    p = { a: p.a, b: 7 }
  } catch {
    p = { a: p.a + 1, b: p.b }
  }
  return p.a * 10 + p.b
}

/** A carried local assigned inside an `if` branch, then a fallible call in the same block: the throw carries the
 * value the branch wrote (the lift is re-declared after the compound statement, not only after a direct assignment). */
export const afterIf = (n: number): number => {
  let r = 0
  try {
    if (n > 0) {
      r = 1
    }
    guard(n - 1)
  } catch {
    return r + 10
  }
  return r
}

/** The same through a `switch` case and a bare block. */
export const afterSwitch = (n: number): number => {
  let r = 0
  let q = 0
  try {
    switch (n) {
      case 1:
        r = 5
        break
      default:
        r = 7
    }
    {
      q = r + 1
    }
    guard(n - 1)
  } catch {
    return r * 10 + q + 100
  }
  return r * 10 + q
}

/** The `switch` alone: the fallible call directly follows it, so the throw carries the case's write only if the
 * state is re-tagged after the `switch` itself (review F7, mutant M15). */
export const afterSwitchOnly = (n: number): number => {
  let r = 0
  try {
    switch (n) {
      case 1:
        r = 5
        break
      default:
        r = 7
    }
    guard(n - 1)
  } catch {
    return r + 100
  }
  return r
}

/** A `try` that assigns no enclosing local, inside a carrying block: its own `throw` is the JavaScript value (its
 * error type is pinned to the function's, not the enclosing block's pair), and the throw it lets through still carries
 * the enclosing state. */
export const innerPlain = (n: number): number => {
  let r = 0
  try {
    r = 1
    try {
      if (n > 5) {
        throw { _tag: "Zero" } as Zero
      }
      guard(n - 1)
    } catch {
      guard(n - 7)
    }
    r = 2
    guard(n - 3)
  } catch {
    return r + 10
  }
  return r
}

// T-P2-61: a `Loop.run` loop (`while`, `for (;;)`, `do … while`, a labelled `for…of`) inside a carrying `try` that
// assigns a carried local. Each iteration is a block of the `try`: a throw from any iteration carries the values at
// the throw (it was TSL-E505).

/** A `while` that writes the carried local and throws mid-loop; `i` is a local of the `try` the loop also writes. */
export const whileInTry = (n: number): number => {
  let r = 0
  try {
    let i = n
    while (i >= 0) {
      r = r + guard(i)
      i = i - 1
    }
  } catch {
    return r + 100
  }
  return r
}

/** A labelled `for…of` whose nested `for…of` jumps `continue outer` (a `Loop.run` over the rest of the list). */
export const labelledInTry = (xs: readonly number[]): number => {
  let r = 0
  try {
    outer: for (const x of xs) {
      for (const y of xs) {
        r = r + guard(y)
        if (y > x) continue outer
      }
    }
  } catch {
    return r + 1000
  }
  return r
}

/** `do … while`: two carried locals written in the iteration, the test after the body. */
export const doWhileInTry = (n: number): number => {
  let r = 0
  let k = 0
  try {
    do {
      k = k + 1
      r = r + guard(n - k)
    } while (k < 5)
  } catch {
    return r * 10 + k + 1000
  }
  return r * 10 + k
}

/** `for (;;)` with its own initialiser and update; a `return` from the iteration leaves the function. */
export const forInTry = (n: number): number => {
  let r = 0
  try {
    for (let i = 1; i < 10; i = i + 1) {
      if (i > n) return r
      r = r * 2 + guard(4 - i)
    }
  } catch {
    return r + 100
  }
  return r
}

/** An update that writes the carried local, then a fallible step in the same update. */
export const updateInTry = (n: number): number => {
  let r = 0
  try {
    for (let i = n; i >= 0; r = r + 10, guard(i)) {
      i = i - 1
    }
  } catch {
    return r + 1000
  }
  return r
}

/** An explicit `throw` from an iteration carries the state. */
export const throwInLoop = (n: number): number => {
  let r = 0
  try {
    while (r < 100) {
      r = r + 1
      if (r >= n) {
        throw { _tag: "Zero" } as Zero
      }
    }
  } catch {
    return r * 10
  }
  return r
}

/** Nested `while` loops, both writing the carried local. */
export const nestedWhileInTry = (n: number): number => {
  let r = 0
  try {
    let i = 0
    while (i < 3) {
      let j = 0
      while (j < 3) {
        r = r * 2 + guard(n - i - j)
        j = j + 1
      }
      i = i + 1
    }
  } catch {
    return r + 1000
  }
  return r
}

/** The loop in an `if` branch of the carrying body. */
export const loopInIf = (n: number): number => {
  let r = 0
  try {
    if (n > 0) {
      let i = 3
      while (i >= 0) {
        r = r + guard(i)
        i = i - 1
      }
    }
  } catch {
    return r + 100
  }
  return r
}

/** The loop inside an unlabelled `for…of` (a Lean `for`) of the carrying body. */
export const loopInForOf = (xs: readonly number[]): number => {
  let r = 0
  try {
    for (const x of xs) {
      let i = x
      while (i >= 0) {
        r = r + guard(i)
        i = i - 1
      }
    }
  } catch {
    return r + 100
  }
  return r
}

/** The loop in the handler of a `try` nested in the carrying body. */
export const loopInNestedHandler = (n: number): number => {
  let r = 0
  try {
    try {
      guard(n)
    } catch {
      let i = 3
      while (i >= 0) {
        r = r + guard(i)
        i = i - 1
      }
    }
  } catch {
    return r + 100
  }
  return r
}

/** The loop in the `finally` of a `try` nested in the carrying body: its throw replaces the outcome. */
export const loopInNestedFinally = (n: number): number => {
  let r = 0
  try {
    try {
      r = guard(n)
    } finally {
      let i = 2
      while (i >= 0) {
        r = r + guard(i)
        i = i - 1
      }
    }
  } catch {
    return r + 100
  }
  return r
}

/** The loop in the carrying `try`'s own handler, which an outer carrying `try` catches. */
export const loopInOwnHandler = (n: number): number => {
  let r = 0
  try {
    try {
      r = 1
      guard(n)
    } catch {
      while (r < 5) {
        r = r + 1
        guard(n + 3 - r)
      }
    }
  } catch {
    return r + 100
  }
  return r
}

/** Recursion from a loop inside a carrying `try` (the loop at the pair error type stays monotone). */
export const recLoopInTry = (n: number): number => {
  let r = 0
  try {
    let i = n
    while (i > 0) {
      r = r + recLoopInTry(i - 1) + guard(i - 1)
      i = i - 1
    }
  } catch {
    return r + 1
  }
  return r
}
