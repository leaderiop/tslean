// T-BLT-14: `xs.at(i)` and `s.at(i)` are their own construct (ECMA-262 §23.1.3.1, §22.1.3.2): a negative integer
// counts from the end, an index out of range is `undefined`, `NaN` reads the first element, an infinity is out of
// range. The bracket read `xs[i]` (T-BLT-13) is a property lookup and never counts from the end.
export function last(xs: number[]): number | undefined {
  return xs.at(-1)
}

export function arrAt(xs: number[], i: number): number | undefined {
  return xs.at(i)
}

export function roLast(xs: readonly number[]): number | undefined {
  return xs.at(-1)
}

export function roAt(xs: readonly number[], i: number): number | undefined {
  return xs.at(i)
}

export function strLast(s: string): string | undefined {
  return s.at(-1)
}

export function strAt(s: string, i: number): string | undefined {
  return s.at(i)
}

// The pair rows: the same input through both constructs.
export function bothArr(xs: number[]): [number | undefined, number | undefined] {
  return [xs[-1], xs.at(-1)]
}

export function bothStr(s: string): [string | undefined, string | undefined] {
  return [s[-1], s.at(-1)]
}

export function bothAt(xs: number[], i: number): [number | undefined, number | undefined] {
  return [xs[i], xs.at(i)]
}

export function orZero(xs: number[], i: number): number {
  return xs.at(i) ?? 0
}

export function narrowed(xs: number[], i: number): number {
  const x = xs.at(i)
  if (x === undefined) return -1
  return x
}

// The index is computed: an operand with its own bindings.
export function fromEnd(xs: number[], k: number): number | undefined {
  return xs.at(-1 - k)
}

// The receiver is a call result.
export function sliceLast(xs: number[], n: number): number | undefined {
  return xs.slice(n).at(-1)
}

export function lastField(s: string): string | undefined {
  return s.split(",").at(-1)
}

// The result of `.at()` is itself the receiver of a member read (an option receiver: `undefined` short-circuits).
export function lastLength(s: string): number | undefined {
  return s.at(-1)?.length
}
