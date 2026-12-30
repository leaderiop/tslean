import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"

/** T-P0-32 (gate H-11, option A): `apps/permission-provenance.ts#visit` keys
 * its `seen` guard on the primitive `name` (`r.name === role.name`) instead of
 * the `Role` reference. This test runs the fixture under Node, renders each
 * result as a Lean literal, and `#guard`s the COMMITTED corpus module
 * (`TsLeanCorpus.Apps.PermissionProvenance`) against it with the real
 * compiler: a diamond, a cycle-free chain, a repeated parent and two distinct
 * roles sharing a name. It also pins the one input on which the fixture now
 * differs from the reference comparison it replaced (and from qadi's
 * `Set<Role>`): two DISTINCT roles with the same name. */

interface Permission { readonly resource: string; readonly action: string }
interface Role { readonly name: string; readonly permissions: ReadonlyArray<Permission>; readonly inherits: ReadonlyArray<Role> }
interface Grant { readonly permission: string; readonly grantedBy: string; readonly path: ReadonlyArray<string> }
interface WalkState { readonly seen: ReadonlyArray<Role>; readonly grants: ReadonlyArray<Grant> }
interface Fixture {
  readonly permissionProvenance: (self: Role) => ReadonlyArray<Grant>
}

/** The fixture's `visit` before T-P0-32, verbatim except the name: the guard
 * compares references (`r === role`), as qadi's `Set<Role>` does. */
const visitByReference = (role: Role, seen: ReadonlyArray<Role>, path: ReadonlyArray<string>): WalkState => {
  if (seen.some((r) => r === role)) {
    return { seen: seen, grants: [] }
  }
  const here: ReadonlyArray<string> = [...path, role.name]
  const seen1: ReadonlyArray<Role> = [...seen, role]
  const ownGrants: ReadonlyArray<Grant> = role.permissions.map((p) => ({ permission: `${p.resource}:${p.action}`, grantedBy: role.name, path: here }))
  return role.inherits.reduce((state: WalkState, parent: Role): WalkState => {
    const child = visitByReference(parent, state.seen, here)
    return { seen: child.seen, grants: [...state.grants, ...child.grants] }
  }, { seen: seen1, grants: ownGrants })
}
const provenanceByReference = (self: Role): ReadonlyArray<Grant> => visitByReference(self, [], []).grants

const perm = (resource: string, action: string): Permission => ({ resource, action })
const role = (name: string, permissions: ReadonlyArray<Permission>, inherits: ReadonlyArray<Role>): Role => ({ name, permissions, inherits })

/** Every graph is built by sharing JS objects, the way qadi's `role()` builds one. */
const grand = role("grand", [perm("doc", "read")], [])
const diamond = role("child", [], [role("pa", [], [grand]), role("pb", [], [grand])])
const chain = role("child", [perm("view", "read")], [role("parent", [perm("approve", "write")], [role("grand", [perm("audit", "read")], [])])])
const leaf = role("leaf", [perm("doc", "read")], [])
const repeated = role("dup", [], [leaf, leaf])
/** Two distinct objects with one name and different permissions: the H-11 divergence. */
const twins = role("child", [], [role("grand", [perm("doc", "read")], []), role("grand", [perm("doc", "write")], [])])

const CASES: ReadonlyArray<readonly [string, Role]> = [["diamond", diamond], ["chain", chain], ["repeated", repeated], ["twins", twins]]

/* ---------------- Lean literals ---------------- */

const str = (s: string) => `(s ${JSON.stringify(s)})`
const list = (xs: ReadonlyArray<string>) => `[${xs.join(", ")}]`
const roleLit = (r: Role): string =>
  `(mk ${JSON.stringify(r.name)} ${list(r.permissions.map((p) => `(p ${JSON.stringify(p.resource)} ${JSON.stringify(p.action)})`))} ${list(r.inherits.map(roleLit))})`
const grantLit = (g: Grant) => `({ permission := ${str(g.permission)}, grantedBy := ${str(g.grantedBy)}, path := ${list(g.path.map(str))} } : Record_PermissionGrant)`

const PRELUDE = `import TsLeanCorpus.Apps.PermissionProvenance
open TsLean TsLeanCorpus.Apps.PermissionProvenance
def s (x : String) : JsString := JsString.ofUtf16 x
def p (r a : String) : Record_Permission := { resource := s r, action := s a }
def mk (name : String) (ps : List Record_Permission) (i : List Record_Role) : Record_Role := { name := s name, permissions := ps, inherits := i }
def okOf {α : Type} (r : Option (Except (JsFault Empty) α)) : Option α :=
  match r with
  | some (Except.ok v) => some v
  | _ => none
`

function leanRun(text: string): Promise<{ readonly status: number | null; readonly output: string }> {
  return lean(text, { buildTargets: ["TsLeanCorpus.Apps.PermissionProvenance"], buildTimeoutMs: 600000, runTimeoutMs: 300000 })
}

const loadFixture = async (): Promise<Fixture> =>
  (await import(pathToFileURL(join(REPO, "fixtures/apps/permission-provenance.ts")).href)) as Fixture

describe("permission-provenance: the name-keyed visit (T-P0-32, H-11 option A)", () => {
  it("Node: the fixture agrees with the reference comparison on every graph whose names identify its roles", async () => {
    const { permissionProvenance } = await loadFixture()
    for (const [label, r] of CASES.filter(([l]) => l !== "twins")) {
      expect(permissionProvenance(r), label).toEqual(provenanceByReference(r))
    }
    expect(permissionProvenance(diamond)).toEqual([{ permission: "doc:read", grantedBy: "grand", path: ["child", "pa", "grand"] }])
    expect(permissionProvenance(chain).map((g) => g.grantedBy)).toEqual(["child", "parent", "grand"])
    expect(permissionProvenance(repeated)).toEqual([{ permission: "doc:read", grantedBy: "leaf", path: ["dup", "leaf"] }])
  })

  it("Node witness of the deviation: two DISTINCT roles sharing a name, the second one's grants are dropped", async () => {
    const { permissionProvenance } = await loadFixture()
    // The reference comparison (and qadi's `Set<Role>`) visits both objects.
    expect(provenanceByReference(twins)).toEqual([
      { permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] },
      { permission: "doc:write", grantedBy: "grand", path: ["child", "grand"] },
    ])
    // The name-keyed fixture treats the second `grand` as already seen.
    expect(permissionProvenance(twins)).toEqual([{ permission: "doc:read", grantedBy: "grand", path: ["child", "grand"] }])
  })

  it("Lean: the committed corpus visit/permissionProvenance evaluate to what Node computes", { timeout: 900000 }, async () => {
    const { permissionProvenance } = await loadFixture()
    const guards = CASES.map(([label, r]) => {
      const expected = list(permissionProvenance(r).map(grantLit))
      return `-- ${label}\n#guard okOf (permissionProvenance (ε := Empty) ${roleLit(r)}).run == some ${expected}`
    })
    // visit itself: the returned `seen` holds each visited name once, in visit order.
    guards.push(`#guard (okOf (visit (ε := Empty) ${roleLit(diamond)} [] []).run).map (·.seen.map (·.name)) == some [s "child", s "pa", s "grand", s "pb"]`)
    guards.push(`#guard (okOf (visit (ε := Empty) ${roleLit(grand)} [mk "grand" [] []] [s "x"]).run).map (·.grants.length) == some 0`)
    const result = await leanRun(`${PRELUDE}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard holding the reference-comparison answer for the twins fails in Lean", { timeout: 900000 }, async () => {
    const wrong = list(provenanceByReference(twins).map(grantLit))
    const result = await leanRun(`${PRELUDE}\n#guard okOf (permissionProvenance (ε := Empty) ${roleLit(twins)}).run == some ${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})
