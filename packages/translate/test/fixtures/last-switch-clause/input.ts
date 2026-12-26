// T-P6-324 fixture: the last clause of a `switch` has nothing to fall into, and clauses without a body share the next one's.
// Every function is run in Node by packages/translate/test/last-switch-clause.test.ts and `#guard`ed on the emitted Lean.

// --- the last clause has no `break` ----------------------------------------------------------------------------------

export const lastCase = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r += 1
      break
    case 2:
      r += 2
  }
  return r + 100
}

export const onlyCase = (x: number): number => {
  let r = 0
  switch (x) {
    case 1: {
      const k = x + 4
      r = k
    }
  }
  return r
}

/** `default` is above, so the last case completes and a value with no label runs the default. */
export const lastCaseUnderDefault = (x: number): number => {
  let r = 0
  switch (x) {
    default:
      r = 9
      break
    case 2:
      r = 2
  }
  return r
}

/** The clauses above return, the last one completes into the statement after the switch. */
export const lastAfterReturns = (x: number): string => {
  let r = "none"
  switch (x) {
    case 1:
      return "one"
    case 2:
    case 3:
      r = "more"
  }
  return `${r}!`
}

/** The last clause may break and may reach its end. */
export const lastMayBreak = (x: number, c: boolean): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    case 2:
      if (c) {
        r = 20
        break
      }
      r = 30
  }
  return r
}

/** Nothing below has a body: the clause above completes too. */
export const emptyClausesBelow = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
    case 2:
    default:
  }
  return r
}

export const defaultThenEmptyCase = (x: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    default:
      r = 9
    case 2:
  }
  return r
}

/** An empty block is no body: `case 1` shares the next one's. */
export const emptyBlock = (x: number): number => {
  let r = 0
  switch (x) {
    case 1: {
    }
    case 2:
      r = 2
      break
    case 3: {
    }
  }
  return r
}

/** The last label has no body, and its value must not run the default. */
export const lastLabelAlone = (x: number): number => {
  switch (x) {
    default:
      return 9
    case 1:
      return 1
    case 2:
  }
  return 0
}

export const noBodyAtAll = (x: number): number => {
  switch (x) {
    case 1:
    default:
    case 2:
  }
  return x
}

// --- labels grouped with `default` -----------------------------------------------------------------------------------

export const caseThenDefault = (x: number): number => {
  switch (x) {
    case 1:
      return 1
    case 2:
    default:
      return 9
  }
}

export const defaultThenCase = (x: number): number => {
  switch (x) {
    case 1:
      return 1
    default:
    case 2:
      return 9
  }
}

export const defaultBetweenLabels = (x: number): number => {
  let r = 0
  switch (x) {
    case 2:
    default:
    case 3:
      r = 9
      break
    case 1:
      r = 1
  }
  return r
}

/** A label of the default's group is written again below: JavaScript takes the first. */
export const labelAgainBelow = (x: number): number => {
  let r = 0
  switch (x) {
    case 2:
    default:
      r = 9
      break
    case 2:
    case 1:
      r = 1
      break
    case 2:
      r = 5
  }
  return r
}

/** A label of the default's group is written above: the case above runs. */
export const labelAgainAbove = (x: number): number => {
  switch (x) {
    case 2:
      return 2
    case 2:
    default:
      return 9
  }
}

/** The switch is its default: the scrutinee still runs, once. */
export const onlyDefaultGroup = (x: number): number => {
  let seen = 0
  const next = (): number => {
    return x + 1
  }
  switch (next()) {
    case 1:
    default:
      seen += 10
  }
  return seen
}

const checked = (x: number): number => {
  if (x === 0) throw new Error("zero")
  return x
}

/** The scrutinee can throw, and no label is compared. */
export const throwingScrutinee = (x: number): number => {
  switch (checked(x)) {
    case 1:
    default:
  }
  return 7
}

export const defaultThrows = (x: number): number => {
  let r = 0
  switch (x) {
    case 0:
    default:
      throw new RangeError("no")
    case 1:
      r = 1
  }
  return r
}

// --- other scrutinees ------------------------------------------------------------------------------------------------

export const ofText = (s: string): string => {
  let r = "-"
  switch (s) {
    case "":
      r = "empty"
      break
    case "a":
    default:
      r = `${s}?`
      break
    case "b":
      r = "b"
  }
  return r
}

export const ofBoolean = (b: boolean): number => {
  let r = 0
  switch (b) {
    case true:
      r = 1
  }
  return r
}

export const ofOptional = (x: number | undefined): number => {
  let r = 0
  switch (x) {
    case 1:
    default:
      r = 9
      break
    case 2:
      r = 2
  }
  return r
}

type Grade = "low" | "mid" | "high"
const gradeOf = (x: number): Grade => (x < 1 ? "low" : x < 2 ? "mid" : "high")

/** Every member has a label, and the last one completes. */
export const ofUnion = (x: number): number => {
  let r = 0
  const g: Grade = gradeOf(x)
  switch (g) {
    case "low":
      r = 1
      break
    case "mid":
      r = 2
      break
    case "high":
      r = 3
  }
  return r
}

type Shape =
  | { readonly kind: "dot"; readonly at: number }
  | { readonly kind: "bar"; readonly len: number }
  | { readonly kind: "box"; readonly len: number; readonly wide: number }

const shapeOf = (x: number): Shape => (x === 0 ? { kind: "dot", at: 5 } : x === 1 ? { kind: "bar", len: 6 } : { kind: "box", len: 7, wide: x })

/** The labels of the default's group are the members no clause above took: its body knows the member. */
export const narrowedInGroup = (x: number): number => {
  const s = shapeOf(x)
  switch (s.kind) {
    case "dot":
      return s.at
    case "bar":
      return s.len
    case "box":
    default:
      return s.wide
  }
}

/** The last clause completes, and the rest of the function knows what it was. */
export const narrowedAfter = (x: number): number => {
  const s = shapeOf(x)
  let r = 0
  switch (s.kind) {
    case "dot":
      return s.at
    case "bar":
      return s.len
    case "box":
      r = s.len
  }
  return r + s.wide
}

// --- positions -------------------------------------------------------------------------------------------------------

export const inLoop = (n: number): number => {
  let total = 0
  for (let i = 0; i < n; i += 1) {
    switch (i) {
      case 1:
        continue
      case 0:
      default:
        total += 1
        break
      case 3:
        total += 30
    }
    total += 100
  }
  return total
}

/** A nested switch ends the last clause of each switch. */
export const nested = (x: number, y: number): number => {
  let r = 0
  switch (x) {
    case 1:
      r = 1
      break
    case 2:
      switch (y) {
        case 1:
          r = 10
          break
        case 2:
          r += 20
      }
      r += 100
  }
  return r
}

export const lastHoldsTry = (x: number): number => {
  let r = 0
  switch (x) {
    case 5:
      r = 5
      break
    case 0:
    case 1:
      try {
        r = checked(x)
      } catch {
        r = -1
      }
  }
  return r
}

/** Enough cases for the flat form of a long chain. */
export const manyCases = (x: number): number => {
  let r = 0
  switch (x) {
    case 0: r = 10; break
    case 1: r = 11; break
    case 2: r = 12; break
    case 3: r = 13; break
    case 4: r = 14; break
    case 5: r = 15; break
    case 6: r = 16; break
    case 7: r = 17; break
    case 8: r = 18; break
    case 9: r = 19; break
    case 10: r = 20; break
    case 11: r = 21; break
    case 12: r = 22; break
    case 13: r = 23; break
    case 14: r = 24; break
    case 15: r = 25; break
    case 16:
    default: r = 1; break
    case 17: r = 27; break
    case 18:
    case 19: r = 28
  }
  return r
}

const scale = (x: number): number => {
  let r = 1
  switch (x) {
    case 3:
    default:
      r = 30
      break
    case 4:
      r = 40
  }
  return r
}
export const CONSTANTS: readonly number[] = [scale(3), scale(4), scale(5)]
export const constant = (i: number): number => CONSTANTS[i] ?? -1
