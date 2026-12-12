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
