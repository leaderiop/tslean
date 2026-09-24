/**
 * §93 pilot (CCR-EL-078) — standalone behavioral check of
 * fixtures/apps/number-guard-erasure.ts's `isValidPermits`/
 * `isBoundedValue`/`clampDepth`, NOT a differential test: synthetic
 * demos of the SUB-R-186 `Number.isInteger`/`Number.isFinite`/
 * `Number.isNaN` constant-erasure capability (qadi's own
 * `RetryingLayer.ts`/`DecisionSinkFeed.ts`/Matcher.ts `Gte`/`Lt`/
 * `Evaluate.ts`'s `clampRelationshipDepth` idiom), not byte-faithful
 * mirrors of a specific real qadi function.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { clampDepth, isBoundedValue, isInvalidPermits, isValidPermits } from "../fixtures/apps/number-guard-erasure.ts"

describe("CCR-EL-078/081: number-guard-erasure.ts", () => {
  it("isValidPermits requires a positive value (the integer guard is vacuous on whole-number JS input)", () => {
    expect(isValidPermits(3)).toBe(true)
    expect(isValidPermits(0)).toBe(false)
  })

  it("isBoundedValue compares two finite values (the finite guard is vacuous on ordinary JS numbers)", () => {
    expect(isBoundedValue(5, 3)).toBe(true)
    expect(isBoundedValue(2, 3)).toBe(false)
  })

  it("clampDepth passes a non-NaN depth through unchanged", () => {
    expect(clampDepth(5)).toBe(5)
    expect(clampDepth(0)).toBe(0)
  })

  it("isInvalidPermits negates a compound && condition", () => {
    expect(isInvalidPermits(3)).toBe(false)
    expect(isInvalidPermits(0)).toBe(true)
  })
})
