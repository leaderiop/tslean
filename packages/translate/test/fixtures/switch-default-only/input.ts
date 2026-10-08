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
