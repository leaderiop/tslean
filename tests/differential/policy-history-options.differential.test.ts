/**
 * §93 pilot differential (CCR-EL-048 follow-through) — the REAL qadi
 * `hasActed` (qadi/packages/core/src/Policy.ts) vs the extracted model
 * (fixtures/apps/policy-history-options.ts), byte-faithful including the
 * omitted-`options` case and the `scope` default.
 *
 * The Lean side proves (proof/Proof/PolicyHistoryOptions.lean):
 *   hasActed_omitted_defaults_to_resource            — omitted options
 *   hasActed_scope_field_omitted_defaults_to_resource — options present,
 *     scope omitted
 *   hasActed_explicit_scope_preserved                 — an explicit scope
 *     is never silently overridden by the default
 *   hasActed_field_visibility_preserved               — INV-PILOT-003
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { assert, describe, expect, it } from "vitest"
import { hasActed as realHasActed } from "../../../qadi/packages/core/src/Policy.ts"
import { hasActed as modelHasActed, type HistoryOptions } from "../../fixtures/apps/policy-history-options.ts"

const EVENTS = ["login", "export", "delete"] as const
const OPTIONS: ReadonlyArray<HistoryOptions | undefined> = [
  undefined,
  {},
  { scope: "Any" },
  { fields: ["ip"] },
  { scope: "Any", fields: ["ip", "device"] },
]

describe("INV-PILOT-003 differential: real qadi hasActed vs the extracted model", () => {
  it("model hasActed agrees with real qadi hasActed on every grid row", () => {
    for (const event of EVENTS) {
      for (const options of OPTIONS) {
        const real = realHasActed(event, options)
        const model = modelHasActed(event, options)
        assert(real._tag === "HasActed")
        expect(model._tag).toBe(real._tag)
        expect(model.event).toBe(real.event)
        expect(model.scope).toBe("scope" in real ? real.scope : undefined)
        expect(model.fields).toEqual("fields" in real ? real.fields : undefined)
      }
    }
  })

  it("omitting scope (options omitted or {}) defaults to Resource", () => {
    for (const event of EVENTS) {
      expect(modelHasActed(event, undefined).scope).toBe("Resource")
      expect(modelHasActed(event, {}).scope).toBe("Resource")
    }
  })

  it("an explicit scope is never silently overridden by the default", () => {
    for (const event of EVENTS) {
      expect(modelHasActed(event, { scope: "Any" }).scope).toBe("Any")
    }
  })
})
