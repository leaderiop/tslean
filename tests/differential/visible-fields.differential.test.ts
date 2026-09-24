/**
 * §93 pilot differential (CCR-EL-060) — the REAL qadi `unionFields`
 * (qadi/packages/core/src/Decision.ts) vs the extracted model
 * (fixtures/apps/visible-fields.ts), byte-faithful including the combined
 * `a === undefined || b === undefined` guard and the `.sort()`
 * canonicalization.
 *
 * The Lean side proves (proof/Proof/VisibleFields.lean):
 *   unionFields_none_left / unionFields_none_right — either side
 *     unrestricted means the union is unrestricted
 *   unionFields_mem — a field is visible under the union iff it was
 *     visible under either side, for ANY two restriction lists
 *   unionFields_witness / unionFields_comm_witness — concrete computed
 *     witnesses
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { unionFields as realUnionFields, type VisibleFields } from "../../../qadi/packages/core/src/Decision.ts"
import { unionFields as modelUnionFields } from "../../fixtures/apps/visible-fields.ts"

const CASES: ReadonlyArray<readonly [VisibleFields, VisibleFields]> = [
  [undefined, undefined],
  [undefined, ["a"]],
  [["a"], undefined],
  [[], []],
  [["a", "b"], ["b", "c"]],
  [["b", "a"], ["c", "a"]],
  [["z", "a", "m"], ["m", "b"]],
]

describe("INV-PILOT-011 differential: real qadi unionFields vs the extracted model", () => {
  it("model unionFields agrees with real qadi unionFields on every grid row", () => {
    for (const [a, b] of CASES) {
      expect(modelUnionFields(a, b)).toEqual(realUnionFields(a, b))
    }
  })

  it("either side unrestricted (undefined) makes the union unrestricted", () => {
    expect(modelUnionFields(undefined, ["a", "b"])).toBeUndefined()
    expect(modelUnionFields(["a", "b"], undefined)).toBeUndefined()
  })

  it("the result is deduped and sorted, matching real qadi's canonicalization", () => {
    expect(modelUnionFields(["b", "a"], ["c", "a"])).toEqual(["a", "b", "c"])
  })
})
