/**
 * §93 pilot — INV-PILOT-005, the fifth real-qadi invariant (CCR-EL-048
 * follow-through, SUB-R-141..147 consumer): a third real qadi module —
 * FieldPath.ts's spec-shape containment order, the machinery
 * `Decision.ts`'s `intersectFields` uses to decide which of two
 * field-visibility specs is the more restrictive one. Byte-faithful to real
 * qadi's actual bodies, including the constructor half (`parseFieldPath`/
 * `shapeOf`/`compareFieldPaths`) originally deferred as separate, larger
 * dialect surface — now landed (SUB-R-144..147: `String.split`, the
 * `arr[arr.length-1]` and `arr.slice(0,-1)` idioms, and the reachFields
 * literal wrap).
 *
 * `SpecShape.reach` is `number` in real qadi (only ever `1` or
 * `Number.POSITIVE_INFINITY` — see the source's own comment); the extractor's
 * reachFields pre-pass (SUB-R-141) detects the `=== Number.POSITIVE_INFINITY`
 * comparison inside `compareShapes` and lowers this one field to `Option Nat`
 * instead of the default `Nat`, since `Nat` has no Infinity to be honest
 * about; `shapeOf`'s own `reach: 1` literal is the reachFields wrap's target.
 */
export interface SpecShape {
  readonly path: ReadonlyArray<string>
  readonly reach: number
}

export type Containment = "Equal" | "ALessB" | "BLessA" | "Incomparable"

export const parseFieldPath = (spec: string): ReadonlyArray<string> => spec.split(".")

export const shapeOf = (spec: string): SpecShape => {
  const segments = parseFieldPath(spec)
  const terminal = segments[segments.length - 1]
  if (terminal === "*") return { path: segments.slice(0, -1), reach: 1 }
  if (terminal === "**") {
    return { path: segments.slice(0, -1), reach: Number.POSITIVE_INFINITY }
  }
  return { path: segments, reach: Number.POSITIVE_INFINITY }
}

const samePath = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((segment, i) => segment === b[i])

const isStrictPrefix = (shorter: ReadonlyArray<string>, longer: ReadonlyArray<string>): boolean =>
  shorter.length < longer.length && shorter.every((segment, i) => segment === longer[i])

// Reordered from real qadi's own file order (compareFieldPaths precedes
// compareShapes there): Lean requires top-down definitions within one
// namespace, no forward references. Function BODIES stay byte-faithful;
// only their relative position moved.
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

export const compareFieldPaths = (specA: string, specB: string): Containment =>
  compareShapes(shapeOf(specA), shapeOf(specB))
