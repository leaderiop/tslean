// T-CHK-32 fixture: a `default` that is not the last clause.
//
// JavaScript matches the cases first and runs the default only when none matches, but a default that completes
// normally continues into the body of the NEXT clause. The TSIR `switch` has one `default` slot read last, so such a default
// cannot be represented: it is refused TSL-E235. Functions named `refused*` are the refusals; every other function is
// extracted, and the translate-side test (packages/translate/test/loops.test.ts) runs it in Node and in real Lean.

export interface Zero {
  readonly _tag: "Zero"
}

// --- refused: the default falls through ---------------------------------------------------------------------------

/** Node: 1011 for every x other than 1 and 2 with `c` (the default falls into `case 2`); the model gave 1009. */
export const refusedMiddleFall = (x: number, c: boolean): number => {
  let r = 0
  if (c) {
    r = 1000
  }
  switch (x) {
    case 1:
      r += 1
      break
    default:
      r += 9
    case 2:
      r += 2
      break
  }
  return r
}

/** The default's last statement is an `if` with a branch that completes (`c` false), so it can fall through. */
export const refusedIfCompletes = (x: number, c: boolean): number => {
  let r = 0
  switch (x) {
    default:
      r += 9
      if (c) {
        break
      }
    case 2:
      r += 2
      break
  }
  return r
}

/** An `if` whose THEN jumps and whose ELSE is absent completes through the missing else. */
export const refusedIfNoElse = (x: number, c: boolean): number => {
  let r = 0
  switch (x) {
    default:
      if (c) {
        return 7
      }
    case 2:
      r += 2
      break
  }
  return r
}

/** The default is followed by an empty-case group, then a case: still not the last clause. */
export const refusedBeforeGroup = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      r += 5
    case 2:
    case 3:
      r += 3
      break
  }
  return r
}

/** A braced default that completes (the block form of the common shape) falls through the same way. */
export const refusedBlock = (x: number): number => {
  let r = 0
  switch (x) {
    default: {
      r += 9
    }
    case 2:
      r += 2
      break
  }
  return r
}

/** A terminating case ahead of the default: the refusal is located on the default clause that can fall, not on the cases. */
export const refusedAfterTerminatingCase = (x: number): number => {
  let r = 0
  switch (x) {
    case 0:
      return 100
    default:
      r += 1
    case 4:
      r += 4
      break
    case 5:
      r += 5
      break
  }
  return r
}

// --- extracted controls: the default is last ----------------------------------------------------------------------

/** Control: the default is last and ends in `break`. */
export const lastWithBreak = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r += 1
      break
    case 2:
      r += 2
      break
    default:
      r += 9
      break
  }
  return r
}

/** Control: the default is last and has no `break` (it falls out of the switch). */
export const lastWithoutBreak = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r += 1
      break
    case 2:
      r += 2
      break
    default:
      r += 9
  }
  return r
}

/** Control: a last, EMPTY default. */
export const lastEmpty = (x: number): number => {
  let r = 5
  switch (x) {
    case 1:
      r += 1
      break
    default:
  }
  return r
}

// --- extracted controls: the default is in the middle and jumps ---------------------------------------------------

/** The middle default ends in `break`. */
export const middleBreak = (x: number, c: boolean): number => {
  let r = 0
  if (c) {
    r = 1000
  }
  switch (x) {
    case 1:
      r += 1
      break
    default:
      r += 9
      break
    case 2:
      r += 2
      break
  }
  return r
}

/** The middle default ends in `return`. */
export const middleReturn = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      return x + 50
    case 2:
      r = 2
      break
  }
  return r + 1000
}

/** The middle default ends in `continue` of the enclosing loop. */
export const middleContinue = (n: number): number => {
  let total = 0
  for (let i = 0; i < n; i += 1) {
    switch (i) {
      case 1:
        total += 10
        break
      default:
        total += 1
        continue
      case 3:
        total += 30
        break
    }
    total += 100
  }
  return total
}

/** The middle default ends in `throw`. */
export const middleThrow = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      throw { _tag: "Zero" } as Zero
    case 2:
      r = 2
      break
  }
  return r
}

/** The middle default ends in an `if`/`else` whose branches all jump (one `break`, one `return`). */
export const middleIfElse = (x: number, c: boolean): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      r += 9
      if (c) {
        break
      } else {
        return 77
      }
    case 2:
      r = 2
      break
  }
  return r + 1000
}

/** The middle default's `if` has its jumps nested one level deeper. */
export const middleNestedIf = (x: number, c: boolean, d: boolean): number => {
  let r = 0
  switch (x) {
    default:
      if (c) {
        if (d) {
          r = 4
          break
        } else {
          r = 5
          break
        }
      } else {
        r = 6
        break
      }
    case 2:
      r = 2
      break
  }
  return r
}

/** Several empty-case groups around a terminating middle default. */
export const middleBetweenGroups = (x: number): number => {
  let r = 0
  switch (x) {
    case 0:
    case 1:
      r = 1
      break
    default:
      r = 9
      break
    case 2:
    case 3:
      r = 2
      break
    case 4:
      r = 4
      break
  }
  return r
}

/** The middle default is the FIRST clause. */
export const middleFirst = (x: number): number => {
  let r = 0
  switch (x) {
    default:
      r = 8
      break
    case 7:
      r = 7
      break
  }
  return r
}

/** A braced middle default that ends in `break` (the block form): a block is its statements, so it terminates. */
export const middleBlock = (x: number, c: boolean): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default: {
      const k = c ? x + 10 : x + 20
      r += k
      break
    }
    case 2: {
      r = 2
      break
    }
  }
  return r
}

/** An inner switch keeps its own last-clause rule: its default is last, so it extracts, inside a terminating middle default. */
export const middleNestedSwitch = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      switch (y) {
        case 1:
          r += 10
          break
        default:
          r += 20
          break
      }
      break
    case 2:
      r = 2
      break
  }
  return r
}

// --- extracted: a default with no body shares the next clause's -----------------------------------------------------

/** An EMPTY default above a case is a grouping: `r = 2` for every x (T-P6-324; refused before). */
export const emptyDefaultAbove = (x: number): number => {
  let r = 0
  switch (x) {
    default:
    case 2:
      r = 2
      break
  }
  return r
}
