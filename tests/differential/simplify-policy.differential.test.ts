/**
 * CCR-EL-088 differential — the memoized-walk resynthesis: the curated
 * plain-recursive `simplify` (fixtures/apps/simplify-policy.ts, extracted
 * and proven) is compared, STRUCTURALLY, against real qadi's own
 * `simplify` (Simplify.ts) — its explicit-stack, reference-identity-
 * memoized walk — over a grid of policy trees, including trees with
 * genuine reference sharing (the one case where a memoized and an
 * unmemoized walk could in principle disagree, and — per
 * simplify-policy.ts's own doc comment argument — provably never do,
 * since `rebuild` is a pure function of a node and its already-simplified
 * children).
 *
 * Real qadi's own leaf tags carry fields (`permission`, `role`, …) the
 * curated fixture's two representative leaves don't — `simplify` never
 * inspects a leaf's own fields (every leaf tag's `rebuild` arm is `(p) =>
 * () => p`), so the comparison is STRUCTURAL (`_tag`/`fieldStrategy`/
 * `combining` and recursive shape only, a leaf collapsed to the single
 * marker "LEAF"), not a field-for-field value comparison.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import * as RealPolicy from "../../../qadi/packages/core/src/Policy.ts"
import { simplify as realSimplify } from "../../../qadi/packages/core/src/Simplify.ts"
import { permission } from "../../../qadi/packages/core/src/Permission.ts"
import {
  simplify as fixtureSimplify,
  type Policy as FixturePolicy,
} from "../../fixtures/apps/simplify-policy.ts"

interface ShapeNode {
  readonly _tag: string
  readonly [key: string]: unknown
}

/** Collapses a policy tree (real OR fixture — both share the same `_tag`
 * shape for every composite tag) to a structural signature: every leaf
 * becomes "LEAF" (its own fields are never inspected by `simplify`), every
 * composite keeps its own tag, strategy/combining, and recursive shape. */
const shape = (p: ShapeNode): string => {
  switch (p._tag) {
    case "AllOf":
    case "AnyOf":
      return `${p._tag}(${p.fieldStrategy})[${(p.policies as ReadonlyArray<ShapeNode>).map(shape).join(",")}]`
    case "Not":
      return `Not[${shape(p.policy as ShapeNode)}]`
    case "Labeled":
      return `Labeled(${p.label})[${shape(p.policy as ShapeNode)}]`
    case "Obliged":
      return `Obliged(${typeof p.obligation === "string" ? p.obligation : (p.obligation as { readonly id: string }).id})[${shape(p.policy as ShapeNode)}]`
    case "Rules":
      return `Rules(${p.combining})[${(p.rules as ReadonlyArray<{ condition: ShapeNode }>).map((r) => shape(r.condition)).join(",")}]`
    default:
      return "LEAF"
  }
}

const permA = RealPolicy.hasPermission(permission("doc", "read"))
const permB = RealPolicy.hasRole("editor")
const leafA: FixturePolicy = { _tag: "HasPermission", label: "a" }
const leafB: FixturePolicy = { _tag: "HasRole", label: "b" }

describe("CCR-EL-088 differential: curated plain-recursive simplify vs real qadi's memoized walk", () => {
  it("a leaf is unchanged", () => {
    expect(shape(realSimplify(permA))).toBe(shape(fixtureSimplify(leafA)))
    expect(shape(realSimplify(permA))).toBe("LEAF")
  })

  it("a singleton AllOf collapses to its own sole child", () => {
    const real = RealPolicy.allOf([permA], { fieldStrategy: "Union" })
    const mine: FixturePolicy = { _tag: "AllOf", policies: [leafA], fieldStrategy: "Union" }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    expect(shape(realSimplify(real))).toBe("LEAF")
  })

  it("a same-strategy nested AllOf is absorbed into its parent", () => {
    const real = RealPolicy.allOf([RealPolicy.allOf([permA, permB], { fieldStrategy: "Union" })], {
      fieldStrategy: "Union",
    })
    const mine: FixturePolicy = {
      _tag: "AllOf",
      policies: [{ _tag: "AllOf", policies: [leafA, leafB], fieldStrategy: "Union" }],
      fieldStrategy: "Union",
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    expect(shape(realSimplify(real))).toBe("AllOf(Union)[LEAF,LEAF]")
  })

  it("a DIFFERENT-strategy nested AllOf is NOT absorbed (but the outer singleton wrapper still collapses)", () => {
    const real = RealPolicy.allOf([RealPolicy.allOf([permA, permB], { fieldStrategy: "Intersection" })], {
      fieldStrategy: "Union",
    })
    const mine: FixturePolicy = {
      _tag: "AllOf",
      policies: [{ _tag: "AllOf", policies: [leafA, leafB], fieldStrategy: "Intersection" }],
      fieldStrategy: "Union",
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    // The inner AllOf(Intersection) is NOT absorbed by the outer Union — but
    // the outer AllOf then has exactly one (unabsorbed) child, so ITS OWN
    // singleton-collapse rule strips the outer wrapper anyway.
    expect(shape(realSimplify(real))).toBe("AllOf(Intersection)[LEAF,LEAF]")
  })

  it("AnyOf absorbs the same way, independently of AllOf", () => {
    const real = RealPolicy.anyOf([RealPolicy.anyOf([permA, permB], { fieldStrategy: "First" })], {
      fieldStrategy: "First",
    })
    const mine: FixturePolicy = {
      _tag: "AnyOf",
      policies: [{ _tag: "AnyOf", policies: [leafA, leafB], fieldStrategy: "First" }],
      fieldStrategy: "First",
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
  })

  it("Not/Labeled/Obliged recurse into their own child, unchanged otherwise", () => {
    const real = RealPolicy.labeled("deny-reason", RealPolicy.not(RealPolicy.obliged({ id: "audit", attributes: {}, advisory: false }, permA)))
    const mine: FixturePolicy = {
      _tag: "Labeled",
      label: "deny-reason",
      policy: { _tag: "Not", policy: { _tag: "Obliged", obligation: "audit", policy: leafA } },
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
  })

  it("a same-strategy AllOf nested inside a Not still simplifies (recursion reaches every child)", () => {
    const real = RealPolicy.not(RealPolicy.allOf([RealPolicy.allOf([permA], { fieldStrategy: "Union" })], { fieldStrategy: "Union" }))
    const mine: FixturePolicy = {
      _tag: "Not",
      policy: {
        _tag: "AllOf",
        policies: [{ _tag: "AllOf", policies: [leafA], fieldStrategy: "Union" }],
        fieldStrategy: "Union",
      },
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    expect(shape(realSimplify(real))).toBe("Not[LEAF]")
  })

  it("Rules simplifies each row's own condition independently, never merging or dropping rows", () => {
    const real = RealPolicy.rules(
      [
        RealPolicy.permitWhen(RealPolicy.allOf([RealPolicy.allOf([permA], { fieldStrategy: "Union" })], { fieldStrategy: "Union" })),
        RealPolicy.denyWhen(permB),
      ],
      { combining: "DenyOverrides" },
    )
    const mine: FixturePolicy = {
      _tag: "Rules",
      combining: "DenyOverrides",
      rules: [
        {
          effect: "Allow",
          condition: {
            _tag: "AllOf",
            policies: [{ _tag: "AllOf", policies: [leafA], fieldStrategy: "Union" }],
            fieldStrategy: "Union",
          },
        },
        { effect: "Deny", condition: leafB },
      ],
    }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    expect(shape(realSimplify(real))).toBe("Rules(DenyOverrides)[LEAF,LEAF]")
  })

  it("genuine reference sharing (the SAME child object reused twice) still simplifies correctly — the one case a memoized vs unmemoized walk could in principle disagree, and provably never does", () => {
    const sharedReal = RealPolicy.allOf([permA], { fieldStrategy: "Union" })
    const real = RealPolicy.allOf([sharedReal, sharedReal], { fieldStrategy: "Union" })
    const sharedMine: FixturePolicy = { _tag: "AllOf", policies: [leafA], fieldStrategy: "Union" }
    const mine: FixturePolicy = { _tag: "AllOf", policies: [sharedMine, sharedMine], fieldStrategy: "Union" }
    expect(shape(realSimplify(real))).toBe(shape(fixtureSimplify(mine)))
    expect(shape(realSimplify(real))).toBe("AllOf(Union)[LEAF,LEAF]")
  })
})
