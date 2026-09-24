/**
 * Matcher evaluation corpus (INV-QD-011/018 tranche, CCR-EL-054): qadi's
 * Matcher.ts `evaluateMatcher` SomeMatch/EveryMatch idiom in corpus form —
 * a matcher whose recursive call sits *inside* a `.some()`/`.every()` array
 * callback, not in ordinary tail position.
 *
 * This is a genuinely new capability, not just a bigger version of the
 * matcher-refs.ts tranche: `referencesTag` (CCR-EL-053) only ever calls
 * itself directly. Here, `evaluateMExpr`'s "some"/"every" cases call
 * themselves from *inside* the lambda passed to `List.any`/`List.all`.
 *
 * MExpr keeps every recursive call's second parameter at the same type
 * (`ReadonlyArray<number>`) by rewrapping each loop element `v` as a fresh
 * singleton `[v]` before recursing — mirroring how real qadi's SomeMatch/
 * EveryMatch hand a narrowed `value` down to their one nested matcher. The
 * "gte" leaf then reads that singleton via `.every`, which on a length-1
 * array is exactly "does this one element satisfy the bound" — the same
 * semantics as real qadi's scalar `Gte`, expressed without array indexing
 * (the dialect's only indexing form is SUB-R-145's `arr[arr.length-1]`,
 * which is type-pinned to `String` lists and not reusable here).
 */
export interface MExpr {
  tag: string // "gte" | "some" | "every"
  bound: number // used by "gte"; unused otherwise
  inner: MExpr | undefined // used by "some"/"every"; unused otherwise
}

export const evaluateMExpr = (self: MExpr | undefined, values: ReadonlyArray<number>): boolean => {
  if (self === undefined) {
    return false
  }
  if (self.tag === "gte") {
    return values.every((v) => v >= self.bound)
  }
  if (self.tag === "some") {
    return values.some((v) => evaluateMExpr(self.inner, [v]))
  }
  if (self.tag === "every") {
    return values.every((v) => evaluateMExpr(self.inner, [v]))
  }
  return false
}
