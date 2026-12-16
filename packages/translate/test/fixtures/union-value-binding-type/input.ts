// T-P6-64: a `const` / `let` holding the VALUE of a fallible `&&` / `||` over a `string | number` union (or over
// numbers), tested LATER through the source variable (`const u = x && (s || boomN(n)); if (u)`). The value is bound by
// `let and_N : <T> ← if …`, so every later reader elaborates against a known type. Each export is run in Node and
// against the emitted Lean by `packages/translate/test/union-value-binding-type.test.ts`.

/** Throws past 100, so a row shows whether the operand ran (the short circuit); else returns its argument. */
function boomN(n: number): number {
  if (n > 100) throw new Error("boom")
  return n
}

/** The reported shape (T-P6-61 probe `pValueLet`): the stored `&&` value, tested by a statement `if`. */
export function storedAnd(x: string | number, s: string | number, n: number): number {
  const u = x && (s || boomN(n))
  if (u) return 1
  return 0
}

/** The `||` dual. */
export function storedOr(x: string | number, s: string | number, n: number): number {
  const u = x || (s || boomN(n))
  if (u) return 1
  return 0
}

/** A term `if` (conditional expression) over the stored value. */
export function storedTerm(x: string | number, s: string | number, n: number): number {
  const u = x && (s || boomN(n))
  return u ? 1 : 0
}

/** A `while` test over the stored (mutable) value: it runs while the value is truthy, then is cleared to `""`. */
export function storedWhile(x: string | number, s: string | number, n: number): number {
  let u = x && (s || boomN(n))
  let k = 0
  while (u) {
    k = k + 1
    u = k > 2 ? "" : u
  }
  return k
}

/** A strict equality over the stored value, then its test. */
export function storedEq(x: string | number, s: string | number, n: number): number {
  const u = x || (s || boomN(n))
  if (u === 0) return 2
  if (u) return 1
  return 0
}

/** Numbers: the stored value of `a && (b || boomN(n))` is a number. */
export function numberStored(a: number, b: number, n: number): number {
  const u = a && (b || boomN(n))
  if (u) return 1
  return 0
}

/** The stored value returned as it is (no test): its value, not only its truthiness, agrees with Node. */
export function storedValue(x: string | number, s: string | number, n: number): string | number {
  const u = x && (s || boomN(n))
  return u
}
