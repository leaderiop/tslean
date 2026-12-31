// T-P6-21: a union of number literal types (`0 | 1 | -1`, the inferred return type of a comparator) maps to the `number`
// model, at every position; a union mixing number literals with literals of another kind, and a bigint literal union,
// stay refused (TSL-E103). Node imports this file (packages/translate/test/number-literal-unions.test.ts) in strip-only
// mode, so the TypeScript `enum` probes live in `enums.ts`.

// The comparator shape: no annotation, the checker infers `1 | -1 | 0` (compare-versions `compareStrings`).
export function compareNumbers(a: number, b: number) {
  if (a > b) return 1
  if (a < b) return -1
  return 0
}

// A caller that returns the callee's result or `0` (compare-versions `compareSegments`): its inferred return is the
// same union, and `r !== 0` on a local of that type is a number comparison.
export function compareSegments(a: readonly number[], b: readonly number[]) {
  const n = a.length < b.length ? a.length : b.length
  for (let i = 0; i < n; i++) {
    const r = compareNumbers(a[i] ?? 0, b[i] ?? 0)
    if (r !== 0) return r
  }
  return compareNumbers(a.length, b.length)
}

// Arithmetic on the result keeps working: the union is a number, not an enum.
export function descending(a: number, b: number): number {
  return -compareNumbers(a, b)
}

export function isLess(a: number, b: number): boolean {
  return compareNumbers(a, b) === -1
}

// A parameter, narrowed by `switch` and by `===`.
export function signName(x: -1 | 0 | 1): string {
  switch (x) {
    case 0:
      return "zero"
    case -1:
      return "negative"
    default:
      return "positive"
  }
}

export function isOne(x: 1 | 2 | 3): boolean {
  return x === 1
}

// A field, an array element, and an optional parameter.
export interface Ranked {
  readonly rank: 1 | 2 | 3
  readonly label: string
}

export function rankOf(r: Ranked): number {
  return r.rank * 10
}

export function total(xs: readonly (0 | 1)[]): number {
  let sum = 0
  for (const x of xs) sum += x
  return sum
}

export function rankOrZero(x?: 1 | 2): number {
  return x === undefined ? 0 : x
}

// `0 | -0`: both are the number zero; `Object.is` stays out of reach as for `number`.
export function zeroes(x: 0 | -0): boolean {
  return x === 0
}

// A local whose declared type is the union, assigned and returned.
export function pick(flag: boolean): number {
  const v: 2 | 4 = flag ? 2 : 4
  return v + 1
}

// Refused, unchanged: number literals mixed with string or boolean literals. A union of bigint literals is a `bigint` (T-P6-323).
export function mixedString(x: "a" | 1 | 2): boolean {
  return x === 1
}

export function mixedBoolean(x: true | 1 | 2): boolean {
  return x === 1
}

export function bigLiterals(x: 1n | 2n): boolean {
  return x === 1n
}
