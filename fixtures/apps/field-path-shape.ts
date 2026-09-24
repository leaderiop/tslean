/**
 * §93 pilot — INV-PILOT-005, the fifth real-qadi invariant (CCR-EL-048
 * follow-through, SUB-R-141..143 consumer): a third real qadi module —
 * FieldPath.ts's spec-shape containment order, the machinery
 * `Decision.ts`'s `intersectFields` uses to decide which of two
 * field-visibility specs is the more restrictive one.
 *
 * Scope note: this fixture excludes `parseFieldPath`/`shapeOf`/
 * `compareFieldPaths` (string-splitting and array-indexed construction of a
 * `SpecShape` — a materially different, larger dialect surface) and extracts
 * only the comparison half: `SpecShape`, `samePath`, `isStrictPrefix`, and
 * `compareShapes`, which take already-built `SpecShape` values. Byte-faithful
 * to real qadi's actual bodies.
 *
 * `SpecShape.reach` is `number` in real qadi (only ever `1` or
 * `Number.POSITIVE_INFINITY` — see the source's own comment); the extractor's
 * reachFields pre-pass (SUB-R-141) detects the `=== Number.POSITIVE_INFINITY`
 * comparison inside `compareShapes` and lowers this one field to `Option Nat`
 * instead of the default `Nat`, since `Nat` has no Infinity to be honest
 * about.
 */
export interface SpecShape {
  readonly path: ReadonlyArray<string>
  readonly reach: number
}

export type Containment = "Equal" | "ALessB" | "BLessA" | "Incomparable"

const samePath = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((segment, i) => segment === b[i])

const isStrictPrefix = (shorter: ReadonlyArray<string>, longer: ReadonlyArray<string>): boolean =>
  shorter.length < longer.length && shorter.every((segment, i) => segment === longer[i])

export const compareShapes = (a: SpecShape, b: SpecShape): Containment => {
  if (samePath(a.path, b.path)) {
    if (a.reach === b.reach) return "Equal"
    return a.reach < b.reach ? "ALessB" : "BLessA"
  }
  if (isStrictPrefix(a.path, b.path)) {
    return a.reach === Number.POSITIVE_INFINITY ? "BLessA" : "Incomparable"
  }
  if (isStrictPrefix(b.path, a.path)) {
    return b.reach === Number.POSITIVE_INFINITY ? "ALessB" : "Incomparable"
  }
  return "Incomparable"
}
