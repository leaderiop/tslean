/**
 * CCR-EL-089 differential — the identity-keyed-dedup resynthesis: the
 * curated, purely-functional `permissionProvenance`
 * (fixtures/apps/permission-provenance.ts, extracted and proven) is
 * compared, STRUCTURALLY, against real qadi's own `permissionProvenance`
 * (Role.ts) — its explicit-stack, reference-identity-memoized DFS — over a
 * grid including genuine reference sharing (a true diamond, built the way
 * `role()` naturally produces one: the SAME `Role` object referenced from
 * two different parents' own `inherits` arrays, exactly how a graph built
 * through `resolveRoleGraph` would look).
 *
 * The curated fixture is TypeScript, run here as ordinary JavaScript — its
 * own `seen.some((r) => r === role)` guard uses JS's `===`, which IS
 * reference equality, byte-identical to real qadi's own `Set<Role>`. So at
 * THIS level (the TS source, executed directly) the fixture is fully,
 * unconditionally faithful to real qadi on every input, adversarial or
 * not — confirmed by the last test case below, which deliberately
 * constructs two independently-built, structurally-identical-but-JS-
 * distinct `Role` objects and shows both implementations agree (both
 * visit them separately). The structural-vs-identity divergence
 * `permission-provenance.ts`'s own doc comment discusses is a property of
 * the LEAN TRANSLATION specifically (Lean values have no reference
 * identity at all), not of this TypeScript source — see the note at the
 * bottom of this file for the full argument.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { role, type Role as RealRole } from "../../../qadi/packages/core/src/Role.ts"
import { permissionProvenance as realPermissionProvenance } from "../../../qadi/packages/core/src/Role.ts"
import {
  permissionProvenance as fixturePermissionProvenance,
  type Role as FixtureRole,
} from "../../fixtures/apps/permission-provenance.ts"

/** Both `Role` shapes (real and fixture) share the same field names — a
 * grant list compares directly, field for field, no structural collapsing
 * needed (unlike CCR-EL-088's `Policy` comparison, every field here IS
 * inspected by the function under test). */
const grants = (rs: ReadonlyArray<{ permission: string; grantedBy: string; path: ReadonlyArray<string> }>) =>
  rs.map((g) => ({ permission: g.permission, grantedBy: g.grantedBy, path: [...g.path] }))

describe("CCR-EL-089 differential: curated functional-seen permissionProvenance vs real qadi's identity-memoized walk", () => {
  it("a leaf role (no permissions, no parents) produces no grants", () => {
    const real = role({ name: "leaf" })
    const mine: FixtureRole = { name: "leaf", permissions: [], inherits: [] }
    expect(grants(realPermissionProvenance(real))).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(grants(realPermissionProvenance(real))).toEqual([])
  })

  it("a single permission, no parents", () => {
    const real = role({ name: "r", permissions: [{ resource: "doc", action: "read" }] })
    const mine: FixtureRole = { name: "r", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    expect(grants(realPermissionProvenance(real))).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(grants(realPermissionProvenance(real))).toEqual([{ permission: "doc:read", grantedBy: "r", path: ["r"] }])
  })

  it("a linear 3-level chain accumulates grants and paths from every ancestor", () => {
    const grand = role({ name: "grand", permissions: [{ resource: "audit", action: "read" }] })
    const parent = role({ name: "parent", permissions: [{ resource: "approve", action: "write" }], inherits: [grand] })
    const real = role({ name: "child", permissions: [{ resource: "view", action: "read" }], inherits: [parent] })

    const mineGrand: FixtureRole = { name: "grand", permissions: [{ resource: "audit", action: "read" }], inherits: [] }
    const mineParent: FixtureRole = { name: "parent", permissions: [{ resource: "approve", action: "write" }], inherits: [mineGrand] }
    const mine: FixtureRole = { name: "child", permissions: [{ resource: "view", action: "read" }], inherits: [mineParent] }

    expect(grants(realPermissionProvenance(real))).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(grants(realPermissionProvenance(real))).toEqual([
      { permission: "view:read", grantedBy: "child", path: ["child"] },
      { permission: "approve:write", grantedBy: "parent", path: ["child", "parent"] },
      { permission: "audit:read", grantedBy: "grand", path: ["child", "parent", "grand"] },
    ])
  })

  it("a TRUE diamond (the SAME grandparent object referenced by two distinct parents) absorbs the shared grant exactly once, via the first-reached path", () => {
    const grand = role({ name: "grand", permissions: [{ resource: "doc", action: "read" }] })
    const parentA = role({ name: "pa", inherits: [grand] })
    const parentB = role({ name: "pb", inherits: [grand] })
    const real = role({ name: "child", inherits: [parentA, parentB] })

    const mineGrand: FixtureRole = { name: "grand", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const mineParentA: FixtureRole = { name: "pa", permissions: [], inherits: [mineGrand] }
    const mineParentB: FixtureRole = { name: "pb", permissions: [], inherits: [mineGrand] }
    const mine: FixtureRole = { name: "child", permissions: [], inherits: [mineParentA, mineParentB] }

    const realGrants = grants(realPermissionProvenance(real))
    expect(realGrants).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(realGrants).toEqual([{ permission: "doc:read", grantedBy: "grand", path: ["child", "pa", "grand"] }])
  })

  it("the SAME role listed twice in one node's own inherits array is visited only once — the sharpest test that the fold threads seen sequentially, not independently per element", () => {
    const leaf = role({ name: "leaf", permissions: [{ resource: "doc", action: "read" }] })
    const real = role({ name: "dup", inherits: [leaf, leaf] })

    const mineLeaf: FixtureRole = { name: "leaf", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const mine: FixtureRole = { name: "dup", permissions: [], inherits: [mineLeaf, mineLeaf] }

    const realGrants = grants(realPermissionProvenance(real))
    expect(realGrants).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(realGrants).toEqual([{ permission: "doc:read", grantedBy: "leaf", path: ["dup", "leaf"] }])
  })

  it("a wide fan-out (four independent parents, no sharing) visits and records each in inherits array order", () => {
    const parents: ReadonlyArray<RealRole> = ["p0", "p1", "p2", "p3"].map((name) =>
      role({ name, permissions: [{ resource: "doc", action: name }] }),
    )
    const real = role({ name: "root", inherits: parents })

    const mineParents: ReadonlyArray<FixtureRole> = ["p0", "p1", "p2", "p3"].map((name) => ({
      name,
      permissions: [{ resource: "doc", action: name }],
      inherits: [],
    }))
    const mine: FixtureRole = { name: "root", permissions: [], inherits: mineParents }

    const realGrants = grants(realPermissionProvenance(real))
    expect(realGrants).toEqual(grants(fixturePermissionProvenance(mine)))
    expect(realGrants.map((g) => g.grantedBy)).toEqual(["p0", "p1", "p2", "p3"])
  })

  it("deep and wide combined — a small realistic hierarchy exercises both dimensions together", () => {
    const grand = role({ name: "grand", permissions: [{ resource: "audit", action: "read" }] })
    const uncleA = role({ name: "uncleA", permissions: [{ resource: "approve", action: "a" }], inherits: [grand] })
    const uncleB = role({ name: "uncleB", permissions: [{ resource: "approve", action: "b" }], inherits: [grand] })
    const real = role({ name: "grandchild", permissions: [{ resource: "view", action: "read" }], inherits: [uncleA, uncleB] })

    const mineGrand: FixtureRole = { name: "grand", permissions: [{ resource: "audit", action: "read" }], inherits: [] }
    const mineUncleA: FixtureRole = { name: "uncleA", permissions: [{ resource: "approve", action: "a" }], inherits: [mineGrand] }
    const mineUncleB: FixtureRole = { name: "uncleB", permissions: [{ resource: "approve", action: "b" }], inherits: [mineGrand] }
    const mine: FixtureRole = {
      name: "grandchild",
      permissions: [{ resource: "view", action: "read" }],
      inherits: [mineUncleA, mineUncleB],
    }

    expect(grants(realPermissionProvenance(real))).toEqual(grants(fixturePermissionProvenance(mine)))
  })

  it("two independently-built, structurally-identical-but-JS-distinct Role objects are STILL visited separately by the curated fixture too, matching real qadi exactly — the TS/JS source's own `===` is reference equality, identically to real qadi's, for every input; see the note below on where the structural-vs-identity divergence actually lives", () => {
    const grandCopy1 = role({ name: "grand", permissions: [{ resource: "doc", action: "read" }] })
    const grandCopy2 = role({ name: "grand", permissions: [{ resource: "doc", action: "read" }] }) // a SEPARATE object, same shape
    const real = role({ name: "child", inherits: [grandCopy1, grandCopy2] })

    const mineGrandCopy1: FixtureRole = { name: "grand", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const mineGrandCopy2: FixtureRole = { name: "grand", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const mine: FixtureRole = { name: "child", permissions: [], inherits: [mineGrandCopy1, mineGrandCopy2] }

    const expected = [
      { permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] },
      { permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] },
    ]
    expect(grants(realPermissionProvenance(real))).toEqual(expected)
    expect(grants(fixturePermissionProvenance(mine))).toEqual(expected)
  })
})

/**
 * A note on where the structural-vs-identity divergence actually lives.
 *
 * `permission-provenance.ts`'s own doc comment argues that a Lean-level
 * structural "seen" is faithful to real qadi's reference-identity "seen"
 * for any `resolveRoleGraph`-produced graph, and that the one case where
 * they COULD diverge (two structurally-identical-but-distinct `Role`
 * objects) is exactly the case `resolveRoleGraph` already forbids. It is
 * tempting to try to demonstrate that divergence with a THIRD test case
 * here, constructing two separate-but-equal `Role` objects and asserting
 * the fixture and real qadi disagree — that test would fail, and rightly
 * so: the fixture is TypeScript, executed here as ordinary JavaScript, so
 * its own `seen.some((r) => r === role)` uses JS's `===`, which IS
 * reference equality, byte-identical to real qadi's own `Set<Role>` — the
 * test directly above confirms this agreement even on the adversarial
 * input. The divergence this file's own module doc discusses is a
 * property of the LEAN TRANSLATION specifically (Lean's inductive values
 * have no reference identity at all — two structurally-equal `Role`
 * VALUES in Lean are not merely equal, they are the same term, so
 * "distinct-but-equal" isn't even constructible there), not of the
 * curated TypeScript source, which is fully, unconditionally faithful to
 * real qadi on every input this test file's own grid — including the
 * adversarial one — already covers. `proof/Proof/PermissionProvenance.lean`'s
 * `visit_seen_guard` theorem is the Lean-side half of this argument; there
 * is no third, empirical test that could check the JS-vs-Lean gap itself,
 * since Lean cannot even construct the input JS's own reference-distinct-
 * but-structurally-equal objects would represent.
 */
