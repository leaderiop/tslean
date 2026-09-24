/**
 * INV-QD differential (role-permissions tranche, CCR-EL-055) — the corpus
 * `flattenPermissions`/`roleNames` (recursion over an UNBOUNDED-fan-out
 * `List RNode` field, CCR-EL-041's fixed-arity sibling) vs the REAL qadi
 * `flattenPermissions`/`roleNames` (Role.ts) over the equivalent role
 * trees.
 *
 * The corpus drops real qadi's `Set`-based identity dedup (a diamond's
 * duplicate key is harmless, not required to be absent — see
 * role-permissions.ts's own header), so this compares by SET membership,
 * not list identity: both sides are converted to a `Set` before comparing.
 *
 * Deterministic: fixed trees, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; Role.ts's own doc comments on
 * `flattenPermissions`/`roleNames` (diamond-safe transitive closure).
 */
import { describe, expect, it } from "vitest"
import { type RNode, flattenPermissions as corpusFlatten, roleNames as corpusNames } from "../../fixtures/apps/role-permissions.ts"
import { permissionKey } from "../../../qadi/packages/core/src/Permission.ts"
import { flattenPermissions as realFlatten, role, roleNames as realNames, type Role } from "../../../qadi/packages/core/src/Role.ts"

function sameSet<T>(a: ReadonlyArray<T> | ReadonlySet<T>, b: ReadonlyArray<T> | ReadonlySet<T>): boolean {
  const sa = new Set(a)
  const sb = new Set(b)
  if (sa.size !== sb.size) return false
  for (const x of sa) if (!sb.has(x)) return false
  return true
}

/** Builds a matched pair: a real qadi `Role` and the equivalent corpus
 * `RNode`, sharing structure (name, permission keys, parents) exactly. */
function pair(
  name: string,
  perms: ReadonlyArray<{ resource: string; action: string }>,
  parents: ReadonlyArray<{ real: Role; node: RNode }>,
): { real: Role; node: RNode } {
  const real = role({ name, permissions: perms, inherits: parents.map((p) => p.real) })
  const node: RNode = { name, perms: perms.map(permissionKey), inherits: parents.map((p) => p.node) }
  return { real, node }
}

describe("INV-QD differential: corpus flattenPermissions/roleNames (list-recursion) vs real qadi Role.ts", () => {
  it("a leaf role (no parents) agrees on permissions and names", () => {
    const { real, node } = pair("viewer", [{ resource: "doc", action: "read" }], [])
    expect(sameSet(corpusFlatten(node), realFlatten(real))).toBe(true)
    expect(sameSet(corpusNames(node), realNames(real))).toBe(true)
  })

  it("a single-parent chain (three levels) agrees", () => {
    const grandparent = pair("admin", [{ resource: "sys", action: "audit" }], [])
    const parent = pair("manager", [{ resource: "doc", action: "approve" }], [grandparent])
    const child = pair("clerk", [{ resource: "doc", action: "read" }], [parent])
    expect(sameSet(corpusFlatten(child.node), realFlatten(child.real))).toBe(true)
    expect(sameSet(corpusNames(child.node), realNames(child.real))).toBe(true)
  })

  it("multi-parent fan-out (three parents, unbounded arity) agrees", () => {
    const p1 = pair("reader", [{ resource: "doc", action: "read" }], [])
    const p2 = pair("writer", [{ resource: "doc", action: "write" }], [])
    const p3 = pair("deleter", [{ resource: "doc", action: "delete" }], [])
    const editor = pair("editor", [{ resource: "doc", action: "publish" }], [p1, p2, p3])
    expect(sameSet(corpusFlatten(editor.node), realFlatten(editor.real))).toBe(true)
    expect(sameSet(corpusNames(editor.node), realNames(editor.real))).toBe(true)
  })

  it("a diamond (two parents sharing a grandparent) agrees — the corpus's un-deduped list still matches the real Set as sets", () => {
    const base = pair("base", [{ resource: "sys", action: "audit" }], [])
    const left = pair("left", [{ resource: "doc", action: "read" }], [base])
    const right = pair("right", [{ resource: "doc", action: "write" }], [base])
    const top = pair("top", [{ resource: "doc", action: "publish" }], [left, right])
    expect(sameSet(corpusFlatten(top.node), realFlatten(top.real))).toBe(true)
    expect(sameSet(corpusNames(top.node), realNames(top.real))).toBe(true)
    // The diamond really is walked twice on the corpus side (no dedup) —
    // confirms this test exercises the duplicate-collapsing case, not a
    // vacuous single-path tree.
    expect(corpusNames(top.node).filter((n) => n === "base").length).toBe(2)
  })
})
