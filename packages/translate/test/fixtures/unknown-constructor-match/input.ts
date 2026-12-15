// T-P0-76: a constructor test of an `unknown` local whose branch reads it is a match on the carrier's constructor.
// The first group is emitted as a match; the second keeps the extraction `(asX v).getDM`, the narrowings no match
// expresses (a user predicate, `&&`, a negated test, a local the function writes) and a branch that never reads it.

// Statement `if`, one per constructor test.
export const strLen = (v: unknown): number => {
  if (typeof v === "string") return v.length
  return -1
}

export const numPlus = (v: unknown): number => {
  if (typeof v === "number") {
    const w = v + 1
    return w
  }
  return 0
}

export const boolNot = (v: unknown): boolean => {
  if (typeof v === "boolean") return !v
  return false
}

export const arrLen = (v: unknown): number => {
  if (Array.isArray(v)) return v.length
  return -1
}

export const nullIs = (v: unknown): number | null => {
  if (v === null) return v
  return 1
}

export const nullFirst = (v: unknown): number | null => {
  if (null === v) return v
  return 2
}

export const undefIs = (v: unknown): number | undefined => {
  if (v === undefined) return v
  return 3
}

export const typeofUndef = (v: unknown): number | undefined => {
  if (typeof v === "undefined") return v
  return 4
}

// An `else` block and an `else if` ladder: one match per rung, the next rung in the wildcard arm.
export const ladder = (v: unknown): number => {
  if (typeof v === "string") {
    return v.length
  } else if (typeof v === "number") {
    return v
  } else if (Array.isArray(v)) {
    return v.length + 100
  } else {
    return -1
  }
}

// A conditional expression, pure arms and arms with bindings.
export const numOr = (v: unknown, d: number): number => (typeof v === "number" ? v : d)

export const strLenOr = (v: unknown): number => (typeof v === "string" ? v.length + 1 : 0)

// A closure in the arm reads the payload.
export const arrSelf = (v: unknown): boolean => {
  if (Array.isArray(v)) return v.some((x) => x === null || v.length > 2)
  return false
}

// Nested matches on two locals.
export const bothStr = (a: unknown, b: unknown): string => {
  if (typeof a === "string") {
    if (typeof b === "string") return a + b
    return a
  }
  return ""
}

// The same test again inside the arm: the inner match ends, the outer arm's payload is read after it.
export const twice = (v: unknown): number => {
  if (typeof v === "string") {
    if (typeof v === "string") {
      const n = v.length
      if (n > 1) return n
    }
    return v.length + 10
  }
  return 0
}

// Both arms absent.
export const undefOrNone = (v: unknown): number | undefined => (v === undefined ? v : undefined)

// --- Kept as the extraction ---

const isStr = (v: unknown): v is string => typeof v === "string"

// The payload is scoped to its arm: a user-predicate re-narrowing of the matched local in the `else` branch, after
// the `if` and in the conditional's `else` arm reads the extraction, never the arm's payload name.
export const elsePred = (v: unknown): number => {
  if (typeof v === "string") {
    return v.length
  } else {
    if (isStr(v)) return v.length + 1
  }
  return 0
}

export const afterIf = (v: unknown): number => {
  if (typeof v === "string") {
    if (v.length > 5) return 1
  }
  if (isStr(v)) return v.length + 2
  return 0
}

export const condElsePred = (v: unknown): number => (typeof v === "string" ? v.length : isStr(v) ? v.length + 1 : 0)

// A user predicate.
export const predLen = (v: unknown): number => (isStr(v) ? v.length : -1)

// A narrowing through `&&`.
export const andLen = (v: unknown, on: boolean): number => (on && typeof v === "string" ? v.length : -1)

// A negated test: the narrowing reaches the code after the `if`.
export const notStr = (v: unknown): number => {
  if (typeof v !== "string") return -1
  return v.length
}

// A local the function writes: the arm's payload could be stale, so the read extracts the current value.
export const written = (input: unknown): number => {
  let v: unknown = input
  if (typeof v === "string") {
    const n = v.length
    v = n
    return n
  }
  return 0
}

// An operand only typed `undefined` (a call): its call stays, so the test is the carrier's `isUndef`.
const nothing = (s: string): undefined => (s.length > 3 ? undefined : undefined)

export const callNil = (v: unknown, s: string): number | undefined => {
  if (v === nothing(s)) return v
  return 5
}

// A conditional whose arm never reads the narrowed local: the plain test.
export const strFlag = (v: unknown): number => (typeof v === "string" ? 1 : 0)

// A branch that never reads the narrowed local: the plain test.
export const isStrFlag = (v: unknown): number => {
  if (typeof v === "string") return 1
  return 0
}
