/**
 * §93 pilot (CCR-EL-083) — standalone behavioral check of
 * fixtures/apps/iterative-role-names.ts's `roleNames`: a byte-faithful copy
 * of real qadi's own `roleNames` (Role.ts), not a differential test against
 * it — there is only one mechanism here, so there is nothing to
 * differentially compare against (unlike role-permissions.ts's CCR-EL-055
 * curated reformulation).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { roleNames } from "../fixtures/apps/iterative-role-names.ts"

describe("CCR-EL-083: iterative-role-names.ts's roleNames", () => {
  it("a leaf role names only itself", () => {
    const leaf = { name: "admin", permissions: [], inherits: [] }
    expect(roleNames(leaf)).toEqual(new Set(["admin"]))
  })

  it("a three-level chain accumulates every ancestor's name", () => {
    const grandparent = { name: "admin", permissions: [], inherits: [] }
    const parent = { name: "manager", permissions: [], inherits: [grandparent] }
    const child = { name: "clerk", permissions: [], inherits: [parent] }
    expect(roleNames(child)).toEqual(new Set(["admin", "manager", "clerk"]))
  })

  it("a diamond (two paths to the same grandparent) dedups to one entry", () => {
    const grandparent = { name: "base", permissions: [], inherits: [] }
    const parentA = { name: "a", permissions: [], inherits: [grandparent] }
    const parentB = { name: "b", permissions: [], inherits: [grandparent] }
    const child = { name: "child", permissions: [], inherits: [parentA, parentB] }
    expect(roleNames(child)).toEqual(new Set(["base", "a", "b", "child"]))
  })

  it("multiple direct parents all contribute", () => {
    const p1 = { name: "p1", permissions: [], inherits: [] }
    const p2 = { name: "p2", permissions: [], inherits: [] }
    const p3 = { name: "p3", permissions: [], inherits: [] }
    const child = { name: "child", permissions: [], inherits: [p1, p2, p3] }
    expect(roleNames(child)).toEqual(new Set(["p1", "p2", "p3", "child"]))
  })
})
