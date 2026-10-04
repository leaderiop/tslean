// T-CHK-10 (C09.8): a `for (let x of xs)` head whose body assigns `x`, run by
// Node and by the emitted Lean (tests/differential/for-of-head.differential.test.ts
// compares them). The per-iteration binding is a fresh mutable local; the
// array and the outer locals are untouched by it.

/** Compound assignment to the head binding. */
export const bumpEach = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    x += 1
    t += x
  }
  return t
}

/** `x++` and a plain assignment, then a read: each iteration starts from the element. */
export const stepEach = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    x++
    x = x * 2
    t += x
  }
  return t
}

/** The mutation is not written back to the array. */
export const arrayUntouched = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    x = 100
    t += x
  }
  let u = 0
  for (const y of xs) {
    u += y
  }
  return t + u
}

/** The head binding shadows an outer `x`; the outer one is not assigned. */
export const shadowsOuter = (xs: readonly number[]): number => {
  const x = 1000
  let t = 0
  for (let x of xs) {
    x += 1
    t += x
  }
  return t + x
}

/** `continue` and `break` after the assignment. */
export const jumps = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    x = x + 10
    if (x === 12) {
      continue
    }
    if (x > 20) {
      break
    }
    t += x
  }
  return t
}

/** Assigned in a branch only: the other iterations read the element. */
export const branchOnly = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    if (x > 2) {
      x = 0
    }
    t += x
  }
  return t
}

/** A labelled `break` out of a nested loop (the `Loop.run` emission) with a mutated head. */
export const labelled = (xs: readonly number[]): number => {
  let t = 0
  outer: for (let x of xs) {
    x += 1
    for (let i = 0; i < 3; i = i + 1) {
      if (x + i > 6) {
        break outer
      }
      t += x
    }
  }
  return t
}

/** An unmutated `let` head. */
export const unmutated = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    t += x
  }
  return t
}
