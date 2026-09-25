/**
 * §93 pilot (CCR-EL-086) — standalone behavioral check of
 * fixtures/apps/group-by-head.ts's `groupByHead`: a byte-faithful copy of
 * real qadi's own function (FieldPath.ts), not a differential test against
 * it — there is only one mechanism here, so there is nothing to
 * differentially compare against.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { groupByHead } from "../fixtures/apps/group-by-head.ts"

describe("CCR-EL-086: group-by-head.ts's groupByHead", () => {
  it("no tails groups nothing", () => {
    expect(groupByHead([])).toEqual(new Map())
  })

  it("an empty tail (no head) is dropped", () => {
    expect(groupByHead([[]])).toEqual(new Map())
  })

  it("a single tail groups under its own head, dropping it from the rest", () => {
    expect(groupByHead([["a", "x", "y"]])).toEqual(new Map([["a", [["x", "y"]]]]))
  })

  it("two tails sharing a head both contribute to the same group, in encounter order", () => {
    expect(groupByHead([["a", "x"], ["a", "y"]])).toEqual(new Map([["a", [["x"], ["y"]]]]))
  })

  it("distinct heads get distinct groups, in first-encountered (insertion) order", () => {
    expect(groupByHead([["b", "y"], ["a", "x"]])).toEqual(new Map([["b", [["y"]]], ["a", [["x"]]]]))
  })

  it("a mix of shared and unique heads groups correctly", () => {
    expect(groupByHead([["a", "x"], ["b", "y"], ["a", "z"]])).toEqual(
      new Map([["a", [["x"], ["z"]]], ["b", [["y"]]]]),
    )
  })

  it("a single-segment tail groups under its own head with an empty rest", () => {
    expect(groupByHead([["only"]])).toEqual(new Map([["only", [[]]]]))
  })
})
