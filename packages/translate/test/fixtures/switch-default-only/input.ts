/** T-CHK-22: a `switch` with only a `default` arm. JavaScript runs the default block once, in its own `switch` block scope. */

/** The closing `break` leaves the switch. */
export const closing = (x: number): number => {
  let r = 0
  switch (x) {
    default:
      r = x + 1
      break
  }
  return r + 10
}

/** An early `break` inside an `if`: the rest of the default is skipped on that path. */
export const earlyBreak = (x: number, flag: boolean): number => {
  let r = 0
  switch (x) {
    default:
      r = 1
      if (flag) {
        break
      }
      r = 2
  }
  return r * 100 + x
}

/** `break` in a nested `if`/`else`, with statements after. */
export const earlyBreakElse = (x: number): number => {
  let r = 0
  switch (x) {
    default:
      if (x > 0) {
        r = 1
      } else {
        r = 2
        break
      }
      r += 10
  }
  return r
}

/** The default returns. */
export const returns = (x: number): number => {
  switch (x) {
    default:
      return x * 2
  }
}

/** A conditional `return` in the default, then code after the switch. */
export const returnsConditionally = (x: number): number => {
  switch (x) {
    default:
      if (x > 0) {
        return 1
      }
  }
  return 0
}

/** An empty default. */
export const emptyDefault = (x: number): number => {
  switch (x) {
    default:
  }
  return x + 1
}

/** A default that declares a binding shadowing an outer one: the binding does not outlive the `switch`. */
export const shadows = (x: number): number => {
  const y = 5
  let r = 0
  switch (x) {
    default: {
      const y = x + 100
      r = y
      break
    }
  }
  return r + y
}

/** The switch inside a loop: `continue` and `break` of the loop keep their meaning. */
export const inLoop = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i++) {
    switch (i) {
      default:
        if (i === 2) {
          continue
        }
        s += i
        break
    }
    s += 100
  }
  return s
}

/** `break` of the enclosing loop from the default, labelled. */
export const breaksLoop = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    switch (i) {
      default:
        if (i === 3) {
          break outer
        }
        s += i
    }
  }
  return s
}

/** A scrutinee that can throw is still evaluated. */
const check = (x: number): number => {
  if (x < 0) {
    throw x
  }
  return x
}

export const effectfulScrutinee = (x: number): number => {
  let r = 0
  switch (check(x)) {
    default:
      r = 7
  }
  return r
}

/** Two default-only switches in a row, and nested. */
export const nested = (x: number): number => {
  let r = 0
  switch (x) {
    default:
      switch (x + 1) {
        default:
          r += 1
      }
      r += 2
  }
  switch (r) {
    default:
      r += 4
  }
  return r
}

/** A default-only switch right after an `if` with no `else`: the default is not that `if`'s `else`. */
export const afterIf = (x: number, c: boolean): number => {
  let r = 0
  if (c) {
    r = 1
  }
  switch (x) {
    default:
      r += 10
  }
  return r
}

/* T-CHK-31: a switch WITH case arms evaluates its scrutinee once and compares the bound value with each label. */

/** A scrutinee that throws is evaluated once, before the first label is compared. */
export const swThrowing = (x: number): number => {
  let r = 0
  switch (check(x)) {
    case 1:
      r = 10
      break
    case 2:
      r = 20
      break
    case 3:
      r = 30
      break
    default:
      r = 99
  }
  return r
}

const twice = (x: number): number => x * 2

/** A pure call as the scrutinee; one arm groups two labels (`case 4: case 6:`). */
export const swPure = (x: number): number => {
  switch (twice(x)) {
    case 2:
      return 1
    case 4:
    case 6:
      return 2
    default:
      return 3
  }
}

/** A string scrutinee: a concatenation (not a local), compared with string labels. */
export const swString = (s: string): number => {
  switch (s + "!") {
    case "a!":
      return 1
    case "b!":
    case "c!":
      return 2
    default:
      return 3
  }
}

/** A number scrutinee that is a local, with zero and positive labels (negative labels are in
 * packages/front/test/fixtures/switch-negative-label, T-CHK-33): NaN, the infinities and -1 match no label. */
export const swNumber = (x: number): number => {
  switch (x) {
    case 0:
      return 2
    case 1:
      return 3
    case 7:
      return 1
    default:
      return 4
  }
}

/** `x * -1` is `-0` for `x = 0`: JavaScript's `===` has `-0 === 0`, so the arm for `0` runs. */
export const swNegZero = (x: number): number => {
  switch (x * -1) {
    case 0:
      return 1
    case 1:
      return 2
    default:
      return 3
  }
}

/** An optional number scrutinee: `undefined` matches no number label. */
export const swOptional = (x: number | undefined): number => {
  switch (x) {
    case 1:
      return 1
    case 2:
      return 2
    default:
      return 3
  }
}

/** An optional string scrutinee: `undefined` matches no label, and the empty string is a label. */
export const swOptString = (x: string | undefined): number => {
  switch (x) {
    case "":
      return 1
    case "q":
      return 4
    default:
      return 2
  }
}

/** A computed optional scrutinee (`x ?? 4`) with the same arms. */
export const swNullish = (x: number | undefined): number => {
  switch (x ?? 4) {
    case 1:
      return 1
    case 4:
      return 2
    default:
      return 3
  }
}

/** A boolean scrutinee (a comparison): both labels. */
export const swBoolean = (x: number): number => {
  switch (x > 0) {
    case true:
      return 1
    case false:
      return 2
  }
  return 0
}

/** A scrutinee whose call is after another effect-free statement, the switch followed by code. */
export const swThenCode = (x: number): number => {
  let r = 0
  switch (twice(x)) {
    case 2:
      r = 1
      break
    case 4:
      r = 2
      break
    default:
      r = 3
  }
  return r * 10 + 1
}

/** The T-CHK-31 reproduction: `check(x)` ran three times for one `switch` (the first result unused, then once in the
 * first arm's test, and once more in the `else` of the second arm's). */
export const swRepro = (x: number, c: boolean): number => {
  let r = 0
  switch (check(x)) {
    case 1:
      r = 1
      break
    case 2:
      r = 2
      break
    default:
      r = 3
  }
  if (c) {
    r += 1
  }
  return r
}

const sign = (x: number): string => (x > 0 ? "pos" : x < 0 ? "neg" : "zero")

/** A scrutinee that is no bare name AND reads a call's result (reviewer, T-CHK-31): `let switch_n := …` must come after
 * the `let sign_n ← sign x` it reads, or the Lean does not elaborate (the unbound `sign_n`). */
export const swDerived = (x: number): number => {
  switch (sign(x) + "!") {
    case "pos!":
      return 1
    case "neg!":
      return 2
    default:
      return 3
  }
}
