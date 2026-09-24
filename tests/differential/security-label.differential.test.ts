/**
 * §93 pilot differential (CCR-EL-048 follow-through) — the REAL qadi
 * `compareLabels`/`labelDominates`/`join`/`meet`
 * (qadi/packages/core/src/SecurityLabel.ts) vs the extracted model
 * (fixtures/apps/security-label.ts), byte-faithful function bodies.
 *
 * The Lean side proves (proof/Proof/SecurityLabel.lean):
 *   join_dominates_left / join_dominates_right — INV-PILOT-004: the join of
 *     any two labels dominates both operands, for every possible label —
 *     the negation of the documented ADR-QD-029 under-classification defect
 *   labelDominates_refl — a label dominates itself (Bell–LaPadula)
 *
 * Here: the model's functions must agree with the REAL qadi functions on
 * every grid row, including incomparable pairs and empty compartments.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import {
  compareLabels as realCompareLabels,
  join as realJoin,
  labelDominates as realLabelDominates,
  meet as realMeet,
  type SecurityLabel,
} from "../../../qadi/packages/core/src/SecurityLabel.ts"
import {
  compareLabels as modelCompareLabels,
  join as modelJoin,
  labelDominates as modelLabelDominates,
  meet as modelMeet,
} from "../../fixtures/apps/security-label.ts"

const LABELS: ReadonlyArray<SecurityLabel> = [
  { level: 0, compartments: [] },
  { level: 1, compartments: ["CRYPTO"] },
  { level: 1, compartments: ["BIO"] },
  { level: 2, compartments: ["CRYPTO"] },
  { level: 2, compartments: ["CRYPTO", "BIO"] },
  { level: 0, compartments: ["CRYPTO", "BIO"] },
]

describe("INV-PILOT-004 differential: real qadi SecurityLabel lattice vs the extracted model", () => {
  it("model compareLabels agrees with real qadi compareLabels on every grid pair", () => {
    for (const a of LABELS) {
      for (const b of LABELS) {
        expect(modelCompareLabels(a, b)).toBe(realCompareLabels(a, b))
      }
    }
  })

  it("model labelDominates agrees with real qadi labelDominates on every grid pair", () => {
    for (const a of LABELS) {
      for (const b of LABELS) {
        expect(modelLabelDominates(a, b)).toBe(realLabelDominates(a, b))
      }
    }
  })

  it("model join agrees with real qadi join on every grid pair, including compartment dedup", () => {
    for (const a of LABELS) {
      for (const b of LABELS) {
        expect(modelJoin(a, b)).toEqual(realJoin(a, b))
      }
    }
  })

  it("model meet agrees with real qadi meet on every grid pair", () => {
    for (const a of LABELS) {
      for (const b of LABELS) {
        expect(modelMeet(a, b)).toEqual(realMeet(a, b))
      }
    }
  })

  it("join always dominates both operands (the property INV-PILOT-004 proves for all labels, not just this grid)", () => {
    for (const a of LABELS) {
      for (const b of LABELS) {
        const j = realJoin(a, b)
        expect(realLabelDominates(j, a)).toBe(true)
        expect(realLabelDominates(j, b)).toBe(true)
      }
    }
  })
})
