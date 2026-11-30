/**
 * R-Identity, collection half (spec 007 §5): records as `Set` elements and as the searched value
 * of `includes`.
 *
 * JS: a `Set` deduplicates by reference, so `setOfTwins()` is 2, and `includes` of an equal but
 * distinct record is false. A naive structural translation answers 1 and true.
 */

export interface Rec {
  readonly id: string
}

export const setOfTwins = (): number => {
  const a: Rec = { id: "x" }
  const b: Rec = { id: "x" }
  return new Set([a, b]).size
}

export const containsRecord = (xs: ReadonlyArray<Rec>, r: Rec): boolean => xs.includes(r)
