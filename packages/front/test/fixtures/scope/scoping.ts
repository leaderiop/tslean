// T-P0-54: the lowered bindings scope exactly as the TSIR (and the Lean the
// translator emits) scopes them.

// A local lambda that calls itself: the TSIR `let` does not bind in its own
// initializer (JavaScript's does), so the self-reference is refused.
export function selfCall(n: number): number {
  const f = (k: number): number => (k <= 0 ? 0 : f(k - 1))
  return f(n)
}

// A binding read from another case: JavaScript shares the case block's scope
// (and throws a ReferenceError here); each TSIR case body is its own scope.
export function crossCase(k: number): number {
  switch (k) {
    case 1:
      const y = 2
      return y
    default:
      return y
  }
}

// The for…of binding ends with the loop: the `NaN` after it is the global.
export function afterForOf(xs: readonly number[]): number {
  let total = 0
  for (const NaN of xs) {
    total = total + NaN
  }
  return total + NaN
}

// The catch binding ends with the handler.
export function afterCatch(n: number): number {
  let r = 0
  try {
    r = n
  } catch (Infinity) {
    r = 1
  }
  return r + Infinity
}
