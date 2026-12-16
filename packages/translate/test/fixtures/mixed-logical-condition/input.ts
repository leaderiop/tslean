// T-P6-50: a mixed `&&` / `||` (operands of different kinds) read only for its truthiness. Each export is run in Node
// and against the emitted Lean by `packages/translate/test/mixed-logical-condition.test.ts`.

/** Throws past 100, so a row shows whether the right operand ran (the short circuit). */
function boom(x: number): boolean {
  if (x > 100) throw new Error("boom")
  return x > 1
}

/** `@std/semver` `checkIdentifier` (`fixtures/generality/std-semver@f834d02/semver/_shared.ts`), verbatim. */
export function checkIdentifier(
  v1: ReadonlyArray<string | number> = [],
  v2: ReadonlyArray<string | number> = [],
): 1 | 0 | -1 {
  if (v1.length && !v2.length) return -1
  if (!v1.length && v2.length) return 1
  return 0
}

/** `if (n && !b)`: a number, then a boolean. */
export function andNumNotBool(n: number, b: boolean): number {
  if (n && !b) return -1
  return 0
}

/** `if (n || b)`: a number, then a boolean. */
export function orNumBool(n: number, b: boolean): number {
  if (n || b) return 1
  return 0
}

/** `!(s && n)`: a string, then a number, under `!` (the value of `!` is a boolean, returned). */
export function notStrAndNum(s: string, n: number): boolean {
  return !(s && n)
}

/** `!(n || s)`: a number, then a string. */
export function notNumOrStr(n: number, s: string): boolean {
  return !(n || s)
}

/** `n && s` as the test of a conditional expression: a number, then a string. */
export function condNumAndStr(n: number, s: string): string {
  return n && s ? "yes" : "no"
}

/** A loop test: `n && s && k < 3` (a number, a string, then a boolean). */
export function whileNumAndStr(n: number, s: string): number {
  let k = 0
  while (n && s && k < 3) k = k + 1
  return k
}

/** A `do … while` test (the loop's other test site): `s && n` (a string, then a number). */
export function doWhileStrAndNum(s: string, n: number): number {
  let k = 0
  do k = k + 1
  while (s && n && k < 4)
  return k
}

/** An operand of a condition that is itself mixed: `(n && b) || s`. */
export function nestedMixed(n: number, b: boolean, s: string): number {
  if ((n && b) || s) return 1
  return 0
}

/** A boolean left operand of an outer `&&` whose right operand is mixed: `b` is a flow site of the outer `&&` (a `false`
 * left value is the result), so as a condition it is tested at its own type, never converted to the union. */
export function boolAndMixed(b: boolean, n: number, s: string): number {
  if (b && (n && s)) return 1
  return 0
}

/** The short circuit of `&&`: `boom(n)` runs only when `s` is truthy. */
export function shortAnd(s: string, n: number): number {
  if (s && boom(n)) return 1
  return 0
}

/** The short circuit of `||`: `boom(m)` runs only when `n` is falsy. */
export function shortOr(n: number, m: number): number {
  if (n || boom(m)) return 1
  return 0
}

/** A union-typed left operand (its truthiness is a `match` on the `Sum_…` carrier) before a fallible right operand: the
 * `&&` binds `boom(n)` under a term-mode `if` whose test must be a Lean `Bool` (review F1). */
export function unionAndFallible(x: string | number, n: number): number {
  if (x && boom(n)) return 1
  return 0
}

/** The `||` counterpart: `boom(n)` runs only when `x` is falsy. */
export function unionOrFallible(x: string | number, n: number): number {
  if (x || boom(n)) return 1
  return 0
}

/** A number left operand (its truthiness is a `match` too) before a fallible right operand, in the condition form. */
export function numAndFallible(n: number, m: number): number {
  if (n && boom(m)) return 1
  return 0
}

/** Nested: `(o || n) && !(s || n)` over an optional string, each `||` mixed, the right operand of `&&` fallible. */
export function nestedOptional(s: string, n: number, o?: string): number {
  if ((o || n) && !(s || n)) return 1
  return 0
}

/** An `else if` ladder of mixed tests, long enough for the flat ladder emission (`FLAT_CHAIN_MIN`, eight rungs). */
export function ladder(n: number, b: boolean, s: string): number {
  if (n && b) return 1
  else if (s && b) return 2
  else if (n && s) return 3
  else if (n === 7) return 4
  else if (n === 8) return 5
  else if (n === 9) return 6
  else if (n === 10) return 7
  else if (b || s) return 8
  return 0
}

/** A read of the value itself (a binding): stays `TSL-E500`. */
export function valueRead(n: number, b: boolean): number | boolean {
  const x = n && b
  return x
}
