/**
 * §93 pilot differential (CCR-EL-048 follow-through) — the REAL qadi
 * `hasRole` (qadi/packages/core/src/Policy.ts) vs the extracted model
 * (fixtures/apps/policy-field-options.ts), byte-faithful to qadi's real
 * signature including the omitted-`options` case (SUB-R-129).
 *
 * The Lean side proves (proof/Proof/PolicyFieldOptions.lean):
 *   fieldsKey_preserves                  — fieldsKey is a pure passthrough
 *   hasRole_field_visibility_preserved   — INV-PILOT-002: hasRole never
 *     drops or corrupts the caller's fields-visibility restriction, for
 *     every options including `none`
 *   hasRole_no_options_means_all_fields  — omitted options, not a Lean
 *     `Option FieldOptions`-shaped construct at all — is spelled `undefined`
 *     at the TS call site below, matching qadi's own optional parameter
 *
 * Here: the model's hasRole must agree with the REAL qadi hasRole on every
 * grid row (role, _tag, and fields — `makeRoleName` is Brand.nominal, the
 * identity at runtime, so comparing `.role` as a plain string is faithful).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { assert, describe, expect, it } from "vitest"
import { hasRole as realHasRole } from "../../../qadi/packages/core/src/Policy.ts"
import { hasRole as modelHasRole, type FieldOptions } from "../../fixtures/apps/policy-field-options.ts"

const ROLES = ["admin", "viewer", "auditor"] as const
const OPTIONS: ReadonlyArray<FieldOptions | undefined> = [undefined, {}, { fields: ["name"] }, { fields: ["name", "email"] }]

describe("INV-PILOT-002 differential: real qadi hasRole vs the extracted model", () => {
  it("model hasRole agrees with real qadi hasRole on every grid row, options omitted included", () => {
    for (const role of ROLES) {
      for (const options of OPTIONS) {
        const real = realHasRole(role, options)
        const model = modelHasRole(role, options)
        assert(real._tag === "HasRole")
        expect(model._tag).toBe(real._tag)
        expect(model.role).toBe(real.role)
        expect(model.fields).toEqual("fields" in real ? real.fields : undefined)
      }
    }
  })

  it("omitting options entirely means all fields are visible — never silently narrowed", () => {
    for (const role of ROLES) {
      const model = modelHasRole(role, undefined)
      expect(model.fields).toBeUndefined()
    }
  })

  it("omitting fields means all fields are visible — never silently narrowed", () => {
    for (const role of ROLES) {
      const model = modelHasRole(role, {})
      expect(model.fields).toBeUndefined()
    }
  })

  it("a supplied fields restriction is never silently dropped", () => {
    for (const role of ROLES) {
      const model = modelHasRole(role, { fields: ["secret"] })
      expect(model.fields).toEqual(["secret"])
    }
  })
})
