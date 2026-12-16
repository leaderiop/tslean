// T-P6-61: an `if` (statement, `else if` rung or `? :`) whose test is the VALUE of a fallible `&&` / `||` over a
// `string | number` union or over numbers. The value is bound by `let and_N ← if …`, and its truthiness, a `match`,
// is the test. Each export is run in Node and against the emitted Lean by
// `packages/translate/test/union-logical-if-decidable.test.ts`.

/** Throws past 100, so a row shows whether the operand ran (the short circuit); else returns its argument. */
function boomN(n: number): number {
  if (n > 100) throw new Error("boom")
  return n
}

/** The same, at the union. */
function boomU(n: number): string | number {
  if (n > 100) throw new Error("boom")
  return n === 2 ? "" : n
}

/** The reported shape (T-P6-50 review): both operands the same union, the right one fallible. */
export function unionAnd(x: string | number, s: string | number, n: number): number {
  if (x && (s || boomN(n))) return 1
  return 0
}

/** The `||` dual. */
export function unionOr(x: string | number, s: string | number, n: number): number {
  if (x || (s || boomN(n))) return 1
  return 0
}

/** Nested: a fallible `&&` inside a fallible `||` inside a `&&`, every operand the union. */
export function unionNested(x: string | number, s: string | number, n: number): number {
  if (x && (s || (x && boomU(n)))) return 1
  return 0
}

/** A term `if` (conditional expression) over the reported shape. */
export function unionTerm(x: string | number, s: string | number, n: number): number {
  return x && (s || boomN(n)) ? 1 : 0
}

/** An `else if` rung over the reported shape. */
export function unionRung(x: string | number, s: string | number, n: number): number {
  if (s === "z") return 2
  else if (x && (s || boomN(n))) return 1
  return 0
}

/** Numbers: the value of `a && (b || boomN(n))` is a number, its truthiness a `match` too. */
export function numberAnd(a: number, b: number, n: number): number {
  if (a && (b || boomN(n))) return 1
  return 0
}

/** A number term `if`, the `||` dual. */
export function numberOrTerm(a: number, b: number, n: number): number {
  return a || (b && boomN(n)) ? 1 : 0
}

/** Control: a pure `&&` VALUE over the union (no `←` binding), whose test keeps its text. */
export function unionPure(x: string | number, s: string | number): number {
  if (x && s) return 1
  return 0
}

/** Control: a plain read of the union (no binding), whose test keeps its text. */
export function unionPlain(x: string | number): number {
  if (x) return 1
  return 0
}

/** Throws past 100; else whether its argument is positive. */
function big(n: number): boolean {
  if (n > 100) throw new Error("boom")
  return n > 0
}

/** Control: a `←`-bound `boolean` is the `Bool` itself, tested as it is. */
export function boolCall(n: number): number {
  if (big(n)) return 1
  return 0
}

/** Control: the `←`-bound union VALUE as an operand of the condition form (`&&` with a boolean): an argument of
 * `&&`, whose text is unchanged. */
export function mixedOuter(x: string | number, s: string | number, n: number, b: boolean): number {
  if ((x && (s || boomN(n))) && b) return 1
  return 0
}
