/**
 * §93 pilot differential (CCR-EL-048) — the REAL qadi `permissionKey`
 * (qadi/packages/core/src/Permission.ts, extracted verbatim into the Lean
 * model as fixtures/apps/permission-key.ts) vs the model's rows.
 *
 * The Lean side proves (proof/Proof/PermissionKey.lean):
 *   key_list_injective      — the list-level collision lemma
 *   permission_key_injective — colon-free segments never collide
 *
 * Here: the TS fixture's permissionKey must agree with the REAL qadi
 * permissionKey on every row, distinct valid permission pairs must produce
 * distinct keys (injectivity OBSERVED), and the raw qadi key on an invalid
 * (colon-carrying) segment demonstrates the collision hazard the contract
 * excludes.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { permissionKey as realPermissionKey } from "../../../qadi/packages/core/src/Permission.ts"
import { permissionKey as modelPermissionKey, type Permission } from "../../fixtures/apps/permission-key.ts"

/** Valid segments (the SEGMENT_PATTERN domain: non-empty, colon-free). */
const RESOURCES = ["doc", "user", "audit-log"] as const
const ACTIONS = ["read", "write", "delete"] as const

const modelKey = (resource: string, action: string): string =>
  modelPermissionKey({ resource, action } as Permission)

describe("INV-PILOT-001 differential: real qadi permissionKey vs the extracted model", () => {
  it("model key equals the real qadi key on every grid row", () => {
    for (const r of RESOURCES) {
      for (const a of ACTIONS) {
        expect(modelKey(r, a)).toBe(realPermissionKey({ resource: r, action: a }))
      }
    }
  })

  it("distinct valid permission pairs never collide (injectivity observed)", () => {
    const keys = new Set<string>()
    for (const r of RESOURCES) {
      for (const a of ACTIONS) {
        const key = modelKey(r, a)
        expect(keys.has(key), `collision on ${key}`).toBe(false)
        keys.add(key)
      }
    }
    expect(keys.size).toBe(RESOURCES.length * ACTIONS.length)
  })

  it("the predecessor's collision hazard is real on invalid segments", () => {
    // qadi's own doc: {a:b, c} and {a, b:c} would collide — the reason the
    // colon-free contract exists. The raw key function still produces the
    // colliding string outside the valid domain.
    const left = realPermissionKey({ resource: "a:b", action: "c" })
    const right = realPermissionKey({ resource: "a", action: "b:c" })
    expect(left).toBe(right)
    expect(left).toBe("a:b:c")
  })
})
