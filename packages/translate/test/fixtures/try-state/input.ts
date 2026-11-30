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
