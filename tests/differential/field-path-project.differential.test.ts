/**
 * CCR-EL-090 differential — the last member of the while-loop/mutable-
 * state subsystem: the curated, `Json`-domain, purely-recursive `project`
 * (fixtures/apps/field-path-project.ts, extracted and proven) is compared
 * against real qadi's own `project` (FieldPath.ts) — its mutable
 * frame-stack walk — over a grid drawn directly from qadi's own
 * `packages/core/test/FieldPath.test.ts` `describe("project", ...)`
 * block (the authoritative behavior spec).
 *
 * Deliberately EXCLUDED, with this explicit caveat rather than a silent
 * omission: real qadi's own 20,000-level-deep "does not overflow"
 * regression case (its own doc comment: "issue #66"). `projectRec` is a
 * real, call-stack-recursive TypeScript function — it does NOT reproduce
 * the stack-safety property real qadi's authors specifically hardened
 * `projectAt` for. This is a genuine, honestly-documented divergence
 * (see `field-path-project.ts`'s own doc comment), not an oversight; the
 * grid below stays at depths well under any practical stack limit.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { project as realProject } from "../../../qadi/packages/core/src/FieldPath.ts"
import { project as fixtureProject } from "../../fixtures/apps/field-path-project.ts"

describe("CCR-EL-090 differential: curated Json-domain project vs real qadi's mutable frame-stack walk", () => {
  it("a bare literal spec grants that key's whole subtree", () => {
    const data = { a: { b: 1, c: 2 }, d: 3 }
    expect(fixtureProject(data, ["a"])).toEqual(realProject(data, ["a"]))
    expect(realProject(data, ["a"])).toEqual({ a: { b: 1, c: 2 } })
  })

  it("`**` grants the whole subtree at the root", () => {
    const data = { a: 1, b: { c: 2 } }
    expect(fixtureProject(data, ["**"])).toEqual(realProject(data, ["**"]))
    expect(realProject(data, ["**"])).toEqual(data)
  })

  it("`**` through a prefix grants that key's whole subtree", () => {
    const data = { a: { b: { c: 1, d: 2 } }, e: 3 }
    expect(fixtureProject(data, ["a.**"])).toEqual(realProject(data, ["a.**"]))
    expect(realProject(data, ["a.**"])).toEqual({ a: { b: { c: 1, d: 2 } } })
  })

  it("a literal one level deeper projects only that nested field", () => {
    const data = { a: { b: 1, c: 2 } }
    expect(fixtureProject(data, ["a.b"])).toEqual(realProject(data, ["a.b"]))
    expect(realProject(data, ["a.b"])).toEqual({ a: { b: 1 } })
  })

  it("root-level `*` caps every top-level object child to an empty stub, passing scalars through", () => {
    const data = { a: { b: 1 }, c: 2 }
    expect(fixtureProject(data, ["*"])).toEqual(realProject(data, ["*"]))
    expect(realProject(data, ["*"])).toEqual({ a: {}, c: 2 })
  })

  it("a spec naming an absent field is silently skipped", () => {
    const data = { a: 1 }
    expect(fixtureProject(data, ["missing"])).toEqual(realProject(data, ["missing"]))
    expect(realProject(data, ["missing"])).toEqual({})
  })

  it("an empty spec list projects to nothing", () => {
    const data = { a: 1 }
    expect(fixtureProject(data, [])).toEqual(realProject(data, []))
    expect(realProject(data, [])).toEqual({})
  })

  it("two specs merging on the same key: a deeper spec plus a sibling `*` — deeper wins, `*` still marks presence", () => {
    const data = { a: { b: 1, c: 2 } }
    expect(fixtureProject(data, ["a.b", "a.*"])).toEqual(realProject(data, ["a.b", "a.*"]))
  })

  it("two independent specs at different keys both survive", () => {
    const data = { a: 1, b: 2, c: 3 }
    expect(fixtureProject(data, ["a", "c"])).toEqual(realProject(data, ["a", "c"]))
    expect(realProject(data, ["a", "c"])).toEqual({ a: 1, c: 3 })
  })

  it("a spec deeper than the data degrades to omission through a scalar", () => {
    const data = { a: 1 }
    expect(fixtureProject(data, ["a.b"])).toEqual(realProject(data, ["a.b"]))
    expect(realProject(data, ["a.b"])).toEqual({})
  })

  it("a literal key actually named '*' is matched literally, not as a wildcard", () => {
    const data = { "*": 1, b: 2 }
    expect(fixtureProject(data, ["*"])).toEqual(realProject(data, ["*"]))
  })

  it("two deeper specs sharing a prefix both survive under the same parent", () => {
    const data = { a: { b: 1, c: 2, d: 3 } }
    expect(fixtureProject(data, ["a.b", "a.c"])).toEqual(realProject(data, ["a.b", "a.c"]))
    expect(realProject(data, ["a.b", "a.c"])).toEqual({ a: { b: 1, c: 2 } })
  })

  it("a moderately nested realistic hierarchy (depth 5, well under any practical stack limit)", () => {
    const data = { a: { b: { c: { d: { e: 1, f: 2 }, g: 3 }, h: 4 }, i: 5 }, j: 6 }
    expect(fixtureProject(data, ["a.b.c.d.e"])).toEqual(realProject(data, ["a.b.c.d.e"]))
  })
})
