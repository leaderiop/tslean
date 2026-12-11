// T-P0-62: `a ** b` lowers to the `Math.pow` libCall and runs `JsNum.pow`
// (Number::exponentiate). Every function is checked against a fresh Node run
// in packages/translate/test/exponentiation.test.ts.

export function power(a: number, b: number): number {
  return a ** b
}

export function square(a: number): number {
  return a ** 2
}

/** `a ** b ** c` is `a ** (b ** c)`: 2 ** 3 ** 2 = 2 ** 9 = 512, not 64. */
export function chain(a: number, b: number, c: number): number {
  return a ** b ** c
}

/** A negative base needs parentheses; the parity of the exponent decides the sign. */
export function negCube(a: number): number {
  return (-a) ** 3
}

/** The power is an operand: precedence above `*` and `+`. */
export function affine(a: number, b: number): number {
  return 2 * a ** b + 1
}

/** The control: `Math.pow` and `**` are the same operation. */
export function viaMath(a: number, b: number): number {
  return Math.pow(a, b)
}

/** A power in a loop condition and a loop body. */
export function sumOfSquares(n: number): number {
  let s = 0
  for (let i = 1; i ** 2 <= n; i++) s += i ** 2
  return s
}
