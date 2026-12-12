// T-P2-117: a truthiness test over an option, as the condition of an emitted `if … then do … else do …`, after the
// same mutable was reassigned with a `some`-wrapped nullish value. The test is a `Bool`; Lean must take it as the
// condition whatever the preceding statements are.

/** The task's repro: `q || 5` at `number` after `q = (q ?? 7) as number | undefined`. */
export const reassignedOr = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  const w = q || 5
  return [w]
}

/** The T-P0-61 form: `q ??= 7` then `q ||= 5`, whose left operand is the local at its declared `option` type. */
export const assignOr = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q ??= 7
  const w = (q ||= 5)
  return [w, q]
}

/** The same `||` without the reassignment (the shape that already elaborated before T-P2-117). */
export const plainOr = (x: number, present: boolean): number[] => {
  const q: number | undefined = present ? x : undefined
  const w = q || 5
  return [w]
}

// The same test reaches every other `if` the translator emits for a truthiness test, after the same reassignment.

/** An `if` statement (`stmt.ts`, through `testDoc`). */
export const reassignedIf = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  if (q) {
    return [1]
  } else {
    return [2]
  }
}

/** A pure `? :` (`(if <test> then a else b)`). */
export const reassignedTernary = (x: number, present: boolean): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  const w = q ? 1 : 2
  return [w]
}

/** A `? :` with a fallible arm (`let cond_N ← if <test> then do … else do …`). */
export const reassignedTernaryM = (x: number, present: boolean, xs: number[]): number[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  const w = q ? xs[0]! : 2
  return [w]
}

/** `!q`: the test under `!`, whose operand is a `Bool` position (it elaborated before; it must still). */
export const reassignedNot = (x: number, present: boolean): boolean[] => {
  let q: number | undefined = present ? x : undefined
  q = (q ?? 7) as number | undefined
  return [!q]
}
