// T-P2-139: `Array#splice` as a STATEMENT on an owned, non-escaping local builder (spec 007 §4a) is a rebinding of the
// local, `out := TsLean.Array.splice out start deleteCount items`, whose clamping of `start` and `deleteCount` is Node's
// (ECMA-262 §23.1.3.31). The test runs these functions in Node and `#guard`s the emitted Lean against the results.

// --- extracted: the rebinding -------------------------------------------------

/** Remove one element at a relative index (a negative index counts from the end). */
export const removeAt = (xs: readonly number[], i: number): number[] => {
  const out = [...xs]
  out.splice(i, 1)
  return out
}

/** Insert one element before a relative index (nothing is deleted). */
export const insertAt = (xs: readonly string[], i: number, x: string): string[] => {
  const out = [...xs]
  out.splice(i, 0, x)
  return out
}

/** Replace a run of `n` elements by two items. */
export const replaceRun = (xs: readonly number[], start: number, n: number, a: number, b: number): number[] => {
  const out = [...xs]
  out.splice(start, n, a, b)
  return out
}

/** The omitted delete count: everything from `start` on is removed. */
export const truncateFrom = (xs: readonly number[], start: number): number[] => {
  const out = [...xs]
  out.splice(start)
  return out
}

/** Splices in a loop: the builder is the loop's state, and every argument is read before the update. */
export const dropEveryOther = (xs: readonly number[]): number[] => {
  const out = [...xs]
  for (let i = 0; i < out.length; i++) out.splice(i, 1)
  return out
}

/** A builder filled by `push`, then trimmed by `splice` in a branch. */
export const keepFirst = (xs: readonly number[], k: number): number => {
  const out: number[] = []
  for (const x of xs) out.push(x)
  if (out.length > k) out.splice(k, out.length - k)
  return out.length
}

// --- refused: TSL-E313 --------------------------------------------------------

/** The removed elements are kept: the result of `splice` is not a statement update. */
export const keptResult = (xs: readonly number[]): number[] => {
  const out = [...xs]
  const removed = out.splice(0, 1)
  return removed
}

/** A delete count that may be `undefined` (`+0` when passed, to-the-end when omitted) is not admitted. */
export const maybeCount = (xs: readonly number[], n: number | undefined): number[] => {
  const out = [...xs]
  out.splice(0, n)
  return out
}

/** The receiver is a parameter: the caller observes the update. */
export const onParameter = (xs: number[]): number[] => {
  xs.splice(0, 1)
  return xs
}

/** A second name holds the builder. */
export const aliased = (xs: readonly number[]): number[] => {
  const out = [...xs]
  const alias = out
  out.splice(0, 1)
  return alias
}
