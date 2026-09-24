/**
 * §93 pilot differential (CCR-EL-048 follow-through) — the REAL qadi
 * `compareShapes` (qadi/packages/core/src/FieldPath.ts) vs the extracted
 * model (fixtures/apps/field-path-shape.ts), byte-faithful function bodies.
 *
 * The Lean side proves (proof/Proof/FieldPathShape.lean):
 *   compareShapes_refl  — a shape is always exactly as broad as itself
 *   compareShapes_symm  — INV-PILOT-005: compareShapes is well-defined
 *     regardless of argument order, for every possible pair of shapes
 *
 * Here: the model's compareShapes must agree with the REAL qadi
 * compareShapes on every grid pair, including the symmetry property the
 * Lean side proves universally — this grid only samples it.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import {
  compareFieldPaths as realCompareFieldPaths,
  compareShapes as realCompareShapes,
  shapeOf as realShapeOf,
  type SpecShape,
} from "../../../qadi/packages/core/src/FieldPath.ts"
import {
  compareFieldPaths as modelCompareFieldPaths,
  compareShapes as modelCompareShapes,
  shapeOf as modelShapeOf,
} from "../../fixtures/apps/field-path-shape.ts"

const SPECS = ["title", "address.street", "address.*", "address.**", "a.b.c", ""]

const SHAPES: ReadonlyArray<SpecShape> = [
  { path: [], reach: 1 },
  { path: [], reach: Number.POSITIVE_INFINITY },
  { path: ["a"], reach: 1 },
  { path: ["a"], reach: Number.POSITIVE_INFINITY },
  { path: ["a", "b"], reach: 1 },
  { path: ["a", "b"], reach: Number.POSITIVE_INFINITY },
  { path: ["x"], reach: Number.POSITIVE_INFINITY },
]

describe("INV-PILOT-005 differential: real qadi compareShapes vs the extracted model", () => {
  it("model compareShapes agrees with real qadi compareShapes on every grid pair", () => {
    for (const a of SHAPES) {
      for (const b of SHAPES) {
        expect(modelCompareShapes(a, b)).toBe(realCompareShapes(a, b))
      }
    }
  })

  it("compareShapes is symmetric under swap (the property INV-PILOT-005 proves for all shapes, not just this grid)", () => {
    const swap = (c: string): string => (c === "ALessB" ? "BLessA" : c === "BLessA" ? "ALessB" : c)
    for (const a of SHAPES) {
      for (const b of SHAPES) {
        expect(realCompareShapes(b, a)).toBe(swap(realCompareShapes(a, b)))
      }
    }
  })

  it("every shape is exactly as broad as itself", () => {
    for (const a of SHAPES) {
      expect(realCompareShapes(a, a)).toBe("Equal")
    }
  })

  it("model shapeOf agrees with real qadi shapeOf on every spec, including the */** terminals and an empty spec", () => {
    for (const spec of SPECS) {
      expect(modelShapeOf(spec)).toEqual(realShapeOf(spec))
    }
  })

  it("model compareFieldPaths agrees with real qadi compareFieldPaths on every spec pair", () => {
    for (const a of SPECS) {
      for (const b of SPECS) {
        expect(modelCompareFieldPaths(a, b)).toBe(realCompareFieldPaths(a, b))
      }
    }
  })
})
