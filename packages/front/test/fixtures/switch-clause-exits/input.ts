// T-CHK-34 fixture: a `switch` clause whose every path leaves is not a fall-through.
//
// The TSIR `switch` has no fall-through: a clause that can reach its end is refused TSL-E235 (a non-empty case, a
// `default` that is not last). `completesNormally` answers "can control reach the end of this clause". It used to know
// only a trailing jump and an `if` whose two branches jump, so a `try` that returns in both arms, a nested `switch`
// whose clauses all jump and a `while (true)` that returns were refused although no path reaches their end.
//
// Every function runs one clause (`case 1`, or a `default` above `case 2`) that the next clause follows; `case 2` sets
// the marker 777, so a clause that falls through shows 777 in Node. Functions named `refused*` are the refusals (each
// can reach the end of its clause on some input, except where the comment says the refusal is the predicate being
// conservative); every other function is extracted, and the translate-side test (packages/translate/test/switch-scrutinee-once.test.ts)
// runs it in Node and in real Lean. `guard(y)` throws for y = 0, so the handler of a `try` is reachable.

export interface Zero {
  readonly _tag: "Zero"
}

export const guard = (i: number): number => {
  if (i === 0) {
    throw { _tag: "Zero" } as Zero
  }
  return i
}

// --- extracted: a `try` whose every path leaves --------------------------------------------------------------------

/** The block and the handler both return. */
export const tryBothReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y) + 10
      } catch {
        return 20
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The same `try` in a `default` above `case 2` (the middle-default rule of T-CHK-32 uses the same predicate). */
export const tryBothReturnMiddleDefault = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      try {
        return guard(y) + 10
      } catch {
        return 20
      }
    case 2:
      r = 777
      break
  }
  return r
}

/** The block returns and the handler throws. */
export const tryReturnThrow = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y)
      } catch {
        throw { _tag: "Zero" } as Zero
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The block and the handler both `break` out of the outer switch (a `break` leaves the clause). */
export const tryBreakBoth = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        guard(y)
        break
      } catch {
        break
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The block falls out but the `finally` returns: the finalizer decides. */
export const tryFinallyReturns = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        guard(y)
      } finally {
        return r + 100
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The block returns and nothing catches: the `finally` runs and the return continues. */
export const tryNoCatchReturns = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y)
      } finally {
        guard(x)
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** Block returns, handler returns, finalizer completes. */
export const tryCatchFinallyReturns = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y) + 1
      } catch {
        return 2
      } finally {
        guard(x)
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `try` inside a `try`, every path returning. */
export const tryInTry = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        try {
          return guard(y)
        } catch {
          return 1
        }
      } catch {
        return 2
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The handler ends in an `if`/`else` whose branches both return. */
export const tryHandlerIfElse = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y)
      } catch {
        if (x > y) {
          return 3
        } else {
          return 4
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

// --- extracted: a nested `switch` whose every clause leaves --------------------------------------------------------

/** A nested switch with a default: every clause returns. */
export const nestedAllReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        case 1:
          return 11
        default:
          return 12
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The same nested switch in a middle `default`. */
export const nestedAllReturnMiddleDefault = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      switch (y) {
        case 0:
          return 10
        default:
          return 12
      }
    case 2:
      r = 777
      break
  }
  return r
}

/** The inner clauses return, throw, and `continue` the enclosing loop. */
export const nestedMixedJumps = (n: number, y: number): number => {
  let total = 0
  for (let i = 0; i < n; i += 1) {
    switch (i) {
      case 1:
        switch (y) {
          case 0:
            return 100 + total
          case 1:
            throw { _tag: "Zero" } as Zero
          default:
            continue
        }
      case 2:
        total += 777
        break
      default:
        total += 1
    }
    total += 10
  }
  return total
}

/** The inner `default` is in the middle; every clause leaves. */
export const nestedDefaultMiddle = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        default:
          return 12
        case 2:
          return 14
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** Three levels deep, every clause of every level leaves. */
export const nestedThreeDeep = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          switch (x + y) {
            case 1:
              return 1
            default:
              return 2
          }
        default:
          return 3
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The inner switch inside a `try` whose handler returns. */
export const tryAroundNested = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        switch (guard(y)) {
          case 1:
            return 1
          default:
            return 2
        }
      } catch {
        return 3
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

// --- extracted: a loop that only a jump leaves ---------------------------------------------------------------------

/** `while (true)` that returns. */
export const whileTrueReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        r += y + 1
        if (r > 3) {
          return r
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `for (;;)` that returns. */
export const forEverReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      for (;;) {
        r += y + 1
        if (r > 3) {
          return r
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `do … while (true)` that returns. */
export const doWhileTrueReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      do {
        r += y + 1
        if (r > 3) {
          return r
        }
      } while (true)
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `continue` re-enters the loop; only the `return` leaves. */
export const whileTrueContinue = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        r += y + 1
        if (r < 3) {
          continue
        }
        return r
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `break` inside an inner `switch` leaves the inner switch, not the loop. */
export const whileTrueInnerSwitchBreak = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        switch (y) {
          case 0:
            r += 1
            break
          default:
            r += 2
        }
        if (r > 4) {
          return r
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `break` inside an inner loop leaves the inner loop, not the outer `while (true)`. */
export const whileTrueInnerLoopBreak = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        for (let i = 0; i < 5; i += 1) {
          if (i === y) {
            break
          }
          r += 1
        }
        return r
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `break outer` leaves the labelled loop that ENCLOSES the switch: the clause is left, not completed. */
export const whileTrueBreakOuter = (n: number, y: number): number => {
  let total = 0
  outer: for (let i = 0; i < n; i += 1) {
    switch (i) {
      case 1:
        while (true) {
          total += 100
          if (y > 0) {
            break outer
          }
          break outer
        }
      case 2:
        total += 777
        break
      default:
        total += 1
    }
    total += 10
  }
  return total
}

/** A `break` after a `return` is dead: it does not end the loop. */
export const whileTrueDeadBreak = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        return y
        break
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The `finally` returns, so it replaces the block's `break`: the loop is never left by it. */
export const whileTrueFinallyOverridesBreak = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        try {
          guard(y)
          break
        } finally {
          return r + 7
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

// --- extracted: `if` chains of jumps, dead code, braces --------------------------------------------------------------

/** An `if`/`else if`/`else` chain in which every branch leaves a different way. */
export const ifChainLeaves = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      if (y === 0) {
        return 1
      } else if (y === 1) {
        throw { _tag: "Zero" } as Zero
      } else {
        break
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `try` in one branch and a nested switch in the other. */
export const ifTryNested = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      if (y === 0) {
        try {
          return guard(y)
        } catch {
          return 2
        }
      } else {
        switch (y) {
          case 1:
            return 3
          default:
            return 4
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** Statements after a jump are dead: the clause cannot reach its end. */
export const deadAfterReturn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      if (y === 0) {
        return 1
      }
      return 2
      r = 99
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** Statements after an infinite loop are dead. */
export const deadAfterLoop = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        return y
      }
      r = 99
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A braced clause is its statements. */
export const braceTry = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1: {
      const k = y + 1
      try {
        return guard(k - 1)
      } catch {
        return k
      }
    }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

const items = (n: number): number[] => (n === 0 ? [] : [n])

// --- refused: some path reaches the end of the clause ----------------------------------------------------------------

/** The handler falls out (y = 0): Node gives 777. */
export const refusedTryCatchFalls = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        return guard(y)
      } catch {
        r += 1
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The block falls out (y = 1): Node gives 777. */
export const refusedTryBodyFalls = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        r += guard(y)
      } catch {
        return 20
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `try` without a catch whose block falls out (y = 1; y = 0 throws out of the function). */
export const refusedTryFinallyFalls = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      try {
        r += guard(y)
      } finally {
        r += 1
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `try` that returns on every path, but inside an `if` without an `else`: the missing `else` completes (y = 0). */
export const refusedTryInIfNoElse = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      if (y > 0) {
        try {
          return guard(y)
        } catch {
          return 1
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A nested switch WITHOUT a default: a scrutinee that matches no clause falls out (y = 2). */
export const refusedNestedNoDefault = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        case 1:
          return 11
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A nested clause ends in `break`: it leaves the INNER switch and the outer clause continues (y = 1). */
export const refusedNestedBreakClause = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        default:
          break
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A nested clause breaks inside an `if` and returns after it (y = 0, x > 0). */
export const refusedNestedBreakInIf = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          if (x > 0) {
            break
          }
          return 10
        default:
          return 12
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The nested `default` (the last clause) falls out of the nested switch (y = 2). */
export const refusedNestedLastFalls = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        default:
          r += 1
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** An EMPTY nested default completes. */
export const refusedNestedEmptyDefault = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          return 10
        default:
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `break` of the nested switch two levels down, inside a `try`. */
export const refusedNestedBreakInTry = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          try {
            break
          } catch {
            return 1
          }
        default:
          return 12
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A loop with a computed test completes when the test fails (x = 1: `r < 0` is false at once). */
export const refusedWhileCond = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (r < 0) {
        return y
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `while (true)` with a `break` (y = 1). */
export const refusedWhileTrueBreak = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        if (y > 0) {
          break
        }
        return 1
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The `break` is inside a `try` inside the loop. */
export const refusedWhileTrueBreakInTry = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        try {
          if (y > 0) {
            break
          }
          return guard(y)
        } catch {
          return 1
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** The `break` is in the handler of a `try` inside the loop (y = 0). */
export const refusedWhileTrueBreakInCatch = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        try {
          return guard(y)
        } catch {
          break
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A nested clause breaks in the ELSE of an `if` and returns in the THEN (y = 0, x = 1). */
export const refusedNestedBreakInElse = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      switch (y) {
        case 0:
          if (x > 5) {
            return 10
          } else {
            break
          }
        default:
          return 12
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `break` of a labelled loop that IS the clause's loop, written from an inner loop. */
export const refusedLabelledBreakOwn = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      own: while (true) {
        while (true) {
          if (y > 0) {
            break own
          }
          return 1
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `break` of the loop's own label from inside a `for…of` that is inside the loop: it ends the labelled loop, so the clause falls out. */
export const refusedBreakOwnLabelInForOf = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      own: while (true) {
        for (const v of items(1)) {
          break own
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `finally` that can complete holds a `break` of the loop: the `try` completes, and the `break` ends the loop. */
export const refusedWhileTrueBreakInFinallyIf = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      while (true) {
        try {
          r += 1
        } finally {
          if (y < 5) {
            break
          }
        }
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** `for…of` over an array that can be empty (y = 0 gives an empty array). */
export const refusedForOf = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      for (const v of items(y)) {
        return v
      }
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** CONSERVATIVE refusal: `do { return } while (false)` cannot reach its end in JavaScript either, but the predicate does not decide a `do … while` whose test is not the literal `true`. Node never gives 777 here. */
export const refusedDoWhileFalse = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      do {
        return y
      } while (false)
    case 2:
      r = 777
      break
    default:
      r = 5
  }
  return r
}

/** A `default` above a case, ending in a `try` whose handler falls out. */
export const refusedMiddleDefaultTry = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      try {
        return guard(y)
      } catch {
        r += 1
      }
    case 2:
      r = 777
      break
  }
  return r
}
