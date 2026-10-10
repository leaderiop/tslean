/** The plain-function twins of the `Effect.gen` rows of `blocks.ts` (T-FLOW-18). A block's `return` lands at the success
 * channel the author declared, exactly as the `return` of an ordinary function lands at its declared result: each twin is the
 * same TypeScript body with the declared type moved to the function's result, so the SAME site relation (R-Exact and the
 * translator's conversion point) decides it, and the real Lean compiler can check it against Node (a generator block has no
 * Lean emission yet, TSL-E500, T-P5-03b). */
export interface Len {
  readonly length: number
}

export interface Pair {
  readonly a: number
  readonly b: number
}

export interface Rule {
  readonly condition: string
  readonly effect: string
}

export interface NotedRule extends Rule {
  readonly note?: string
}

// matching A
export function matching(): number {
  return 1
}

// widening: number[] -> ReadonlyArray<number>
export function widening(xs: number[]): ReadonlyArray<number> {
  return xs
}

// the declared type is a mutable array of the value's own type
export function narrowing(xs: number[]): number[] {
  return xs
}

// control: the declared type is the value's own record
export function control(p: Pair): Pair {
  return p
}

// a record with an extra optional field lands at a narrower declared record: converted at the conversion point
export function excessField(noted: NotedRule): Rule {
  return noted
}

// a record of the right shape at a declared record
export function recordIntoLen(p: Len): Len {
  return p
}

// the hole: an array lands at a record-typed result
export function hole(xs: ReadonlyArray<number>): Len {
  return xs
}

// a call whose result is an array lands at a record-typed result
export function opaqueIntoRecord(xs: ReadonlyArray<number>): Len {
  return xs.slice(0)
}
