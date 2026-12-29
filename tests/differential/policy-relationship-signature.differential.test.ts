/**
 * §93 pilot differential (CCR-EL-058) — the REAL qadi `hasRelationship` and
 * `hasSignature` (qadi/packages/core/src/Policy.ts) vs the extracted model
 * (fixtures/apps/policy-relationship-signature.ts), byte-faithful including
 * the intersection-typed `options` parameter and the inline-ternary
 * `signerRole` spread.
 *
 * The Lean side proves (proof/Proof/PolicyRelationshipSignature.lean):
 *   hasRelationship_depth_preserved / _fields_preserved / _omitted_is_empty
 *   hasSignature_omitted_defaults_to_resource /
 *     _scope_field_omitted_defaults_to_resource / _explicit_scope_preserved
 *   hasSignature_signerRole_preserved / _fields_preserved
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { assert, describe, expect, it } from "vitest"
import {
  hasCustom as realHasCustom,
  hasRelationship as realHasRelationship,
  hasSignature as realHasSignature,
} from "../../../qadi/packages/core/src/Policy.ts"
import {
  hasCustom as modelHasCustom,
  hasRelationship as modelHasRelationship,
  hasSignature as modelHasSignature,
  type SignatureOptions,
} from "../../fixtures/apps/policy-relationship-signature.ts"

const RELATIONSHIP_OPTIONS: ReadonlyArray<{ readonly depth?: number; readonly fields?: ReadonlyArray<string> } | undefined> = [
  undefined,
  {},
  { depth: 3 },
  { fields: ["parentId"] },
  { depth: 2, fields: ["parentId", "ownerId"] },
]

const SIGNATURE_OPTIONS: ReadonlyArray<SignatureOptions | undefined> = [
  undefined,
  {},
  { scope: "Any" },
  { signerRole: "manager" },
  { fields: ["algorithm"] },
  { scope: "Any", signerRole: "quality-reviewer", fields: ["algorithm", "keyId"] },
]

describe("INV-PILOT-010 differential: real qadi hasRelationship vs the extracted model", () => {
  it("model hasRelationship agrees with real qadi hasRelationship on every grid row", () => {
    for (const options of RELATIONSHIP_OPTIONS) {
      const real = realHasRelationship("reportsTo", options)
      const model = modelHasRelationship("reportsTo", options)
      assert(real._tag === "HasRelationship")
      expect(model._tag).toBe(real._tag)
      expect(model.relation).toBe(real.relation)
      expect(model.depth).toBe("depth" in real ? real.depth : undefined)
      expect(model.fields).toEqual("fields" in real ? real.fields : undefined)
    }
  })

  it("omitting options entirely means depth and fields are both undefined", () => {
    const model = modelHasRelationship("reportsTo", undefined)
    expect(model.depth).toBeUndefined()
    expect(model.fields).toBeUndefined()
  })
})

describe("INV-PILOT-010 differential: real qadi hasSignature vs the extracted model", () => {
  it("model hasSignature agrees with real qadi hasSignature on every grid row", () => {
    for (const options of SIGNATURE_OPTIONS) {
      const real = realHasSignature("authored", options)
      const model = modelHasSignature("authored", options)
      assert(real._tag === "HasSignature")
      expect(model._tag).toBe(real._tag)
      expect(model.meaning).toBe(real.meaning)
      expect(model.scope).toBe("scope" in real ? real.scope : undefined)
      expect(model.signerRole).toBe("signerRole" in real ? real.signerRole : undefined)
      expect(model.fields).toEqual("fields" in real ? real.fields : undefined)
    }
  })

  it("omitting scope (options omitted or {}) defaults to Resource", () => {
    expect(modelHasSignature("authored", undefined).scope).toBe("Resource")
    expect(modelHasSignature("authored", {}).scope).toBe("Resource")
  })

  it("an explicit scope is never silently overridden by the default", () => {
    expect(modelHasSignature("authored", { scope: "Any" }).scope).toBe("Any")
  })

  it("signerRole (the inline-ternary spread form) survives unchanged", () => {
    expect(modelHasSignature("authored", { signerRole: "manager" }).signerRole).toBe("manager")
    expect(modelHasSignature("authored", {}).signerRole).toBeUndefined()
  })
})

const CUSTOM_PARAMS: ReadonlyArray<unknown> = [
  undefined,
  "a-plain-string",
  42,
  { nested: { nested: true }, list: [1, 2, 3] },
  null,
]

describe("INV-PILOT-012 differential: real qadi hasCustom vs the extracted model", () => {
  it("model hasCustom agrees with real qadi hasCustom on every grid row, for an opaque params payload of ANY shape", () => {
    for (const params of CUSTOM_PARAMS) {
      const real = realHasCustom("externalCheck", params, { fields: ["a"] })
      const model = modelHasCustom("externalCheck", params, { fields: ["a"] })
      assert(real._tag === "HasCustom")
      expect(model._tag).toBe(real._tag)
      expect(model.name).toBe(real.name)
      expect(model.params).toEqual("params" in real ? real.params : undefined)
      expect(model.fields).toEqual("fields" in real ? real.fields : undefined)
    }
  })

  it("omitting params entirely means the field is absent, not present-and-undefined", () => {
    const model = modelHasCustom("externalCheck", undefined, undefined)
    expect("params" in model).toBe(false)
  })

  it("params survives unchanged regardless of fields, and vice versa", () => {
    expect(modelHasCustom("externalCheck", { a: 1 }, undefined).params).toEqual({ a: 1 })
    expect(modelHasCustom("externalCheck", undefined, { fields: ["x"] }).fields).toEqual(["x"])
  })
})
