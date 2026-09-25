/**
 * §93 pilot (CCR-EL-083, extended CCR-EL-084, CCR-EL-085) — standalone
 * behavioral check of fixtures/apps/iterative-role-names.ts's `roleNames`/
 * `flattenPermissions`/`flattenAll`: byte-faithful copies of real qadi's
 * own functions (Role.ts), not differential tests against them — there is
 * only one mechanism here, so there is nothing to differentially compare
 * against (unlike role-permissions.ts's CCR-EL-055 curated reformulation).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { flattenAll, flattenPermissions, roleNames } from "../fixtures/apps/iterative-role-names.ts"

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

describe("CCR-EL-084: iterative-role-names.ts's flattenPermissions", () => {
  it("a leaf role grants exactly its own permissions", () => {
    const leaf = { name: "admin", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    expect(flattenPermissions(leaf)).toEqual(new Set(["doc:read"]))
  })

  it("a child inherits a parent's permissions, formatted via the inlined permissionKey", () => {
    const parent = { name: "manager", permissions: [{ resource: "doc", action: "approve" }], inherits: [] }
    const child = { name: "clerk", permissions: [{ resource: "doc", action: "read" }], inherits: [parent] }
    expect(flattenPermissions(child)).toEqual(new Set(["doc:read", "doc:approve"]))
  })

  it("a diamond (two paths to the same grandparent) dedups to one entry", () => {
    const grandparent = { name: "base", permissions: [{ resource: "doc", action: "audit" }], inherits: [] }
    const parentA = { name: "a", permissions: [], inherits: [grandparent] }
    const parentB = { name: "b", permissions: [], inherits: [grandparent] }
    const child = { name: "child", permissions: [], inherits: [parentA, parentB] }
    expect(flattenPermissions(child)).toEqual(new Set(["doc:audit"]))
  })

  it("multiple permissions on one role all contribute", () => {
    const self = { name: "admin", permissions: [{ resource: "doc", action: "read" }, { resource: "doc", action: "write" }], inherits: [] }
    expect(flattenPermissions(self)).toEqual(new Set(["doc:read", "doc:write"]))
  })
})

describe("CCR-EL-085: iterative-role-names.ts's flattenAll", () => {
  it("no roles grants nothing", () => {
    expect(flattenAll([])).toEqual(new Set())
  })

  it("a single role's own flattened permissions", () => {
    const self = { name: "admin", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    expect(flattenAll([self])).toEqual(new Set(["doc:read"]))
  })

  it("two sibling roles' permissions both contribute", () => {
    const a = { name: "a", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const b = { name: "b", permissions: [{ resource: "doc", action: "write" }], inherits: [] }
    expect(flattenAll([a, b])).toEqual(new Set(["doc:read", "doc:write"]))
  })

  it("a shared inherited permission across two roles dedups to one entry", () => {
    const grandparent = { name: "base", permissions: [{ resource: "doc", action: "audit" }], inherits: [] }
    const a = { name: "a", permissions: [], inherits: [grandparent] }
    const b = { name: "b", permissions: [], inherits: [grandparent] }
    expect(flattenAll([a, b])).toEqual(new Set(["doc:audit"]))
  })
})
