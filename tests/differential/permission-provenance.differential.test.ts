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
 * T-P0-32 (gate H-11, option A, 2026-09-30): the curated fixture's `visit`
 * keys its `seen` guard on the role NAME (`r.name === role.name`), no longer
 * on the reference (`r === role`, qadi's `Set<Role>`). The two agree on every
 * graph in which a name determines the role object, in particular on every
 * graph `resolveRoleGraph` produces (it fails with `DuplicateRoleDefinition`
 * on a repeated name and memoizes one object per name): the seeded sweep over
 * resolved catalogues below checks exactly that against the real function.
 * They DISAGREE on a by-value graph holding two DISTINCT roles with one name:
 * the adversarial case below pins that divergence (it used to pin agreement).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { role, resolveRoleGraph, type Role as RealRole, type RoleDefinition } from "../../../qadi/packages/core/src/Role.ts"
import { permissionProvenance as realPermissionProvenance } from "../../../qadi/packages/core/src/Role.ts"
// qadi's own copy of `effect` runs qadi's `resolveRoleGraph` (effect-lean pins another release).
import * as QadiEffect from "../../../qadi/packages/core/node_modules/effect/dist/Effect.js"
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

  it("T-P0-32 divergence: two DISTINCT roles sharing a name are both visited by real qadi, but the name-keyed fixture drops the second one's grants", () => {
    const grandCopy1 = role({ name: "grand", permissions: [{ resource: "doc", action: "read" }] })
    const grandCopy2 = role({ name: "grand", permissions: [{ resource: "doc", action: "write" }] }) // a SEPARATE object, same name
    const real = role({ name: "child", inherits: [grandCopy1, grandCopy2] })

    const mineGrandCopy1: FixtureRole = { name: "grand", permissions: [{ resource: "doc", action: "read" }], inherits: [] }
    const mineGrandCopy2: FixtureRole = { name: "grand", permissions: [{ resource: "doc", action: "write" }], inherits: [] }
    const mine: FixtureRole = { name: "child", permissions: [], inherits: [mineGrandCopy1, mineGrandCopy2] }

    expect(grants(realPermissionProvenance(real))).toEqual([
      { permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] },
      { permission: "doc:write", grantedBy: "grand", path: ["child", "grand"] },
    ])
    expect(grants(fixturePermissionProvenance(mine))).toEqual([{ permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] }])
  })

  it("resolveRoleGraph refuses the divergent input: a repeated role name fails with DuplicateRoleDefinition", () => {
    const exit = QadiEffect.runSync(QadiEffect.exit(resolveRoleGraph([{ name: "grand" }, { name: "grand" }])))
    expect(JSON.stringify(exit)).toContain("DuplicateRoleDefinition")
  })

  it("agrees with real qadi on every role of 400 seeded resolveRoleGraph catalogues (seed 3203)", () => {
    // mulberry32: deterministic, seed recorded in the test name.
    let state = 3203
    const rand = () => {
      state = (state + 0x6d2b79f5) | 0
      let x = Math.imul(state ^ (state >>> 15), 1 | state)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
    const pick = <A,>(xs: ReadonlyArray<A>): A => xs[Math.floor(rand() * xs.length)]!
    const NAMES = ["r0", "r1", "r2", "r3", "r4", "r5", "missing"]
    let compared = 0
    let resolved = 0
    for (let n = 0; n < 400; n += 1) {
      const size = 1 + Math.floor(rand() * 6)
      const definitions: ReadonlyArray<RoleDefinition> = NAMES.slice(0, size).map((name) => ({
        name,
        permissions: Array.from({ length: Math.floor(rand() * 3) }, () => ({ resource: pick(["doc", "ledger"]), action: pick(["read", "write"]) })),
        inherits: Array.from({ length: Math.floor(rand() * 3) }, () => pick(NAMES)),
      }))
      const exit = QadiEffect.runSync(QadiEffect.exit(resolveRoleGraph(definitions, { onUnknownParent: () => undefined })))
      if (exit._tag !== "Success") continue // a cycle (CircularRoleInheritance): no graph to walk
      resolved += 1
      for (const r of exit.value) {
        expect(grants(fixturePermissionProvenance(r as FixtureRole)), JSON.stringify(definitions)).toEqual(grants(realPermissionProvenance(r)))
        compared += 1
      }
    }
    expect(resolved).toBeGreaterThan(100)
    expect(compared).toBeGreaterThan(300)
  })
})

/**
 * A note on where the divergence lives (T-P0-32).
 *
 * Before T-P0-32 the fixture compared references and ran identically to real
 * qadi on every input; the divergence lived only in the LEGACY Lean model
 * (a structural `roleEq`), where "two distinct but equal roles" cannot even be
 * built. H-11 option A moved it into the TypeScript source itself: the fixture
 * and both Lean models now compare names, so the model and the program agree
 * with each other on every input (the new pipeline's
 * `packages/translate/test/permission-provenance.test.ts` #guards the emitted
 * Lean against Node), and the program differs from qadi exactly on graphs with
 * two distinct roles of one name: pinned above, and outside what
 * `resolveRoleGraph` can produce (also checked above).
 */
