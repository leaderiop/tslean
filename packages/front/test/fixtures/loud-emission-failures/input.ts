// T-P0-36: four constructs that once extracted and then failed to elaborate in Lean (plus the catch-handler
// assignment of the T-P0-41 review). Every function here extracts; the translator test elaborates and evaluates them.

// Item 1: assignment to a parameter of a function (a mutable shadow local).
export function incr(x: number): number {
  x = x + 1
  return x
}

export function bump(x: number): number {
  for (let i = 0; i < 3; i++) {
    x += i
  }
  x++
  return x
}

// Item 2: a thrown string literal in a function whose thrown type is the universal value.
export function neg(x: number): number {
  if (x < 0) throw "neg"
  return x
}

// Item 3: a zero-parameter callback passed to an opaque external (no facade form accepts it).
export function ones(xs: number[]): number[] {
  return xs.flatMap(() => 1)
}

// Item 4: a return inside a try body.
export function tryRet(x: number): number {
  try {
    if (x > 0) return 1
    return 2
  } catch {
    return 3
  }
}

export function tryRetThrown(x: number): number {
  try {
    if (x > 0) throw "big"
    return x
  } catch {
    return -1
  }
}

export function catchOnlyReturns(f: () => number): number {
  let r = 0
  try {
    r = f()
  } catch {
    return -1
  }
  return r + 1
}

// The T-P0-41 review's fifth shape: a catch handler that assigns.
export function catchAssign(f: () => number): number {
  let r = 0
  try {
    r = f()
  } catch {
    r = -1
  }
  return r
}
