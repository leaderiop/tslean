// T-P2-26: `Number.isInteger` / `isFinite` / `isNaN` over a number are library calls
// onto `TsLean.JsNum.isInteger` / `isFinite` / `isNaN` (ECMA-262 §21.1.2.10/.2/.4).

export function isInt(x: number): boolean {
  return Number.isInteger(x)
}

export function isFin(x: number): boolean {
  return Number.isFinite(x)
}

export function isNan(x: number): boolean {
  return Number.isNaN(x)
}

export function positiveInt(x: number): number {
  return Number.isInteger(x) && x > 0 ? x : 0
}

// Not a number argument: `Number.isFinite("5")` is `false` (no coercion, unlike the
// global `isFinite`); the model has no row for a string here, so the call stays opaque.
export function finiteString(s: string): boolean {
  return Number.isFinite(s)
}

// `Number.isSafeInteger` has no form (no corpus site uses it): it stays opaque.
export function isSafe(x: number): boolean {
  return Number.isSafeInteger(x)
}
