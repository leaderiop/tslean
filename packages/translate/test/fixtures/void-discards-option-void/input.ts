// T-FLOW-28 (C01.22): a function whose declared result is `void` may return the value of an optional void call
// (`void | undefined`); TypeScript accepts it and no caller can observe the value, so it is discarded.

// The callee: throws for a positive argument (its throw is Node's and Lean's).
const boom = (n: number): void => {
  if (n > 0) throw n
}

// The two shapes of the finding: an expression body and a `return`.
export const exprBody = (cb?: () => void): void => cb?.()
export const blockBody = (cb?: () => void): void => {
  return cb?.()
}
// The same with the optional spelled as a union.
export const unionParam = (cb: (() => void) | undefined): void => cb?.()

export const exprPresent = (n: number): number => {
  exprBody(() => boom(n))
  return n + 10
}
export const exprAbsent = (n: number): number => {
  // (An omitted optional argument, `exprBody()`, is T-FLOW-27's gap, not this one: the absent callee is passed.)
  exprBody(undefined)
  return n + 20
}
export const blockPresent = (n: number): number => {
  blockBody(() => boom(n))
  return n + 30
}
export const blockAbsent = (n: number): number => {
  blockBody(undefined)
  return n + 40
}
export const unionPresent = (n: number): number => {
  unionParam(() => boom(n))
  return n + 50
}
export const unionAbsent = (n: number): number => {
  unionParam(undefined)
  return n + 60
}

// A callback whose declared result is `void` returning `cb?.()`, passed to a function that calls it.
const runIt = (h: () => void): number => {
  h()
  return 1
}
export const declaredCallback = (cb: (() => void) | undefined): number => runIt((): void => cb?.())
export const declaredCallbackPresent = (n: number): number => declaredCallback(() => boom(n)) + n
export const declaredCallbackAbsent = (n: number): number => declaredCallback(undefined) + n
// ... and an inferred one (`() => void | undefined`) at a `() => void` parameter.
export const inferredCallback = (cb: (() => void) | undefined): number => runIt(() => cb?.())
export const inferredCallbackPresent = (n: number): number => inferredCallback(() => boom(n)) + n
export const inferredCallbackAbsent = (n: number): number => inferredCallback(undefined) + n

// In a loop: the void function is called once per iteration, and a void function returns `cb?.()` from inside a loop.
export const inLoop = (cb: (() => void) | undefined, k: number): void => {
  for (let i = 0; i < k; i++) exprBody(cb)
}
export const loopPresent = (k: number): number => {
  inLoop(() => boom(0), k)
  return k
}
export const loopThrows = (k: number): number => {
  inLoop(() => boom(k), k)
  return k
}
export const loopAbsent = (k: number): number => {
  inLoop(undefined, k)
  return k + 1
}
// Present only at iteration 2 (the callee reads the loop variable): it runs there and nowhere else.
export const loopAt = (k: number): number => {
  for (let i = 0; i < k; i++) exprBody(i === 2 ? () => boom(i + 1) : undefined)
  return k
}
export const returnInLoop = (cb: (() => void) | undefined, k: number): void => {
  for (let i = 0; i < k; i++) {
    if (i === 1) return cb?.()
  }
}
export const returnInLoopPresent = (k: number): number => {
  returnInLoop(() => boom(k), k)
  return k + 70
}
export const returnInLoopAbsent = (k: number): number => {
  returnInLoop(undefined, k)
  return k + 80
}

// Around a `try`: a throw of the present callee is caught; an absent callee throws nothing.
export const inTry = (cb: (() => void) | undefined, n: number): number => {
  try {
    blockBody(cb)
    return n
  } catch (e) {
    return -n
  }
}
export const tryPresent = (n: number): number => inTry(() => boom(n), n)
export const tryAbsent = (n: number): number => inTry(undefined, n)
// ... and `return cb?.()` inside the `try` of a void function: the throw escapes through the `finally`.
export const returnInTry = (cb: (() => void) | undefined): void => {
  try {
    return cb?.()
  } finally {
    boom(0)
  }
}
export const returnInTryPresent = (n: number): number => {
  returnInTry(() => boom(n))
  return n + 90
}
export const returnInTryAbsent = (n: number): number => {
  returnInTry(undefined)
  return n + 100
}
