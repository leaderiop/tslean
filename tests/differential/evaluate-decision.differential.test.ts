/**
 * INV-QD-005/018 decision tranche (CCR-EL-042) — the corpus decision-fold vs
 * the REAL qadi `evaluate`, driven through its Effect service lattice.
 *
 * This is the first decision-level differential: the corpus `evalNode` (a pure
 * function over resolved leaves) is compared outcome-by-outcome against qadi's
 * full evaluation pipeline — CurrentSubject wiring, the attribute resolver,
 * the id minter, the clock — with every service provided deterministically by
 * qadi's own testLayer (fail-closed defaults: no relationships, no history).
 *
 * Subject grid × policy grid, including the deny-by-default rows (empty
 * subject, absent attribute) and the boundary attribute values (level == bound
 * grants; level == bound - 1 denies).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-005/INV-QD-018, from
 * qadi/spec/invariants.md.
 */
import { describe, expect, it } from "vitest"
// The runtime that qadi is built with: ours is another version of effect, and its types do not fit.
import * as Effect from "../../../qadi/packages/core/node_modules/effect/dist/Effect.js"
import { evaluate } from "../../../qadi/packages/core/src/Evaluate.ts"
import { permission } from "../../../qadi/packages/core/src/Permission.ts"
import * as P from "../../../qadi/packages/core/src/Policy.ts"
import * as M from "../../../qadi/packages/core/src/Matcher.ts"
import type { Policy } from "../../../qadi/packages/core/src/Policy.ts"
import { isAllowed } from "../../../qadi/packages/core/src/Decision.ts"
import { testLayer, subjectWith } from "../../../qadi/packages/core/test/helpers.ts"
import { evalNode, type PNode } from "../../fixtures/apps/decision-fold.ts"

const perm = (key: string): PNode => ({ tag: "permission", key, bound: 0, left: undefined, right: undefined })
const role = (key: string): PNode => ({ tag: "role", key, bound: 0, left: undefined, right: undefined })
const levelGte = (bound: number): PNode => ({ tag: "levelGte", key: "", bound, left: undefined, right: undefined })
const allOf = (l: PNode, r: PNode): PNode => ({ tag: "allOf", key: "", bound: 0, left: l, right: r })
const anyOf = (l: PNode, r: PNode): PNode => ({ tag: "anyOf", key: "", bound: 0, left: l, right: r })

interface SubjectSpec {
  readonly name: string
  readonly permissions: ReadonlyArray<`${string}:${string}`>
  readonly roles: ReadonlyArray<string>
  readonly level: number | undefined
}

const EMPTY: SubjectSpec = { name: "empty", permissions: [], roles: [], level: undefined }
const LEVEL_3: SubjectSpec = { name: "level-3-boundary", permissions: [], roles: [], level: 3 }
const LEVEL_2: SubjectSpec = { name: "level-2-below", permissions: [], roles: [], level: 2 }

const SUBJECTS: ReadonlyArray<SubjectSpec> = [
  EMPTY,
  { name: "perm-only", permissions: ["doc:read"], roles: [], level: undefined },
  { name: "role-only", permissions: [], roles: ["editor"], level: undefined },
  { name: "level-5", permissions: [], roles: [], level: 5 },
  LEVEL_3,
  LEVEL_2,
  { name: "full", permissions: ["doc:read"], roles: ["editor"], level: 5 },
]

interface PolicyCase {
  readonly name: string
  readonly qadi: Policy
  readonly tree: PNode
}

const LEVEL_GTE_3: PolicyCase = { name: "HasAttribute level gte 3", qadi: P.hasAttribute("level", M.gte(3)), tree: levelGte(3) }

const POLICIES: ReadonlyArray<PolicyCase> = [
  { name: "HasPermission", qadi: P.hasPermission(permission("doc", "read")), tree: perm("doc:read") },
  { name: "HasRole", qadi: P.hasRole("editor"), tree: role("editor") },
  LEVEL_GTE_3,
  {
    name: "AllOf(perm, role)",
    qadi: P.allOf([P.hasPermission(permission("doc", "read")), P.hasRole("editor")]),
    tree: allOf(perm("doc:read"), role("editor")),
  },
  {
    name: "AnyOf(perm, role)",
    qadi: P.anyOf([P.hasPermission(permission("doc", "read")), P.hasRole("editor")]),
    tree: anyOf(perm("doc:read"), role("editor")),
  },
  {
    name: "AnyOf(level, perm)",
    qadi: P.anyOf([P.hasAttribute("level", M.gte(3)), P.hasPermission(permission("doc", "read"))]),
    tree: anyOf(levelGte(3), perm("doc:read")),
  },
  {
    name: "AllOf(AnyOf(level, perm), role)",
    qadi: P.allOf([P.anyOf([P.hasAttribute("level", M.gte(3)), P.hasPermission(permission("doc", "read"))]), P.hasRole("editor")]),
    tree: allOf(anyOf(levelGte(3), perm("doc:read")), role("editor")),
  },
  {
    name: "AllOf(perm, AnyOf(role, level))",
    qadi: P.allOf([P.hasPermission(permission("doc", "read")), P.anyOf([P.hasRole("editor"), P.hasAttribute("level", M.gte(3))])]),
    tree: allOf(perm("doc:read"), anyOf(role("editor"), levelGte(3))),
  },
]

const decideQadi = async (policy: Policy, subject: SubjectSpec): Promise<boolean> => {
  const d = await Effect.runPromise(
    evaluate(policy).pipe(
      Effect.provide(
        testLayer(
          subjectWith({
            permissions: subject.permissions,
            roles: subject.roles,
            attributes: subject.level === undefined ? {} : { level: subject.level },
          }),
        ),
      ),
    ),
  )
  return isAllowed(d)
}

describe("INV-QD-018 decision differential: corpus evalNode vs real qadi evaluate", () => {
  it("agrees allow/deny for every policy x subject pair in the grid", async () => {
    for (const subject of SUBJECTS) {
      for (const policy of POLICIES) {
        const theirs = await decideQadi(policy.qadi, subject)
        const ours = evalNode(policy.tree, [...subject.permissions], [...subject.roles], subject.level)
        expect(ours, `${policy.name} x ${subject.name}`).toBe(theirs)
      }
    }
  })

  it("denies by default: empty subject denies every policy in the grid", async () => {
    for (const policy of POLICIES) {
      const theirs = await decideQadi(policy.qadi, EMPTY)
      expect(theirs, `${policy.name} x empty`).toBe(false)
      expect(evalNode(policy.tree, [], [], undefined), `${policy.name} x empty (corpus)`).toBe(false)
    }
  })

  it("boundary: level == bound grants, level == bound - 1 denies, and qadi agrees", async () => {
    expect(await decideQadi(LEVEL_GTE_3.qadi, LEVEL_3)).toBe(true)
    expect(evalNode(LEVEL_GTE_3.tree, [], [], LEVEL_3.level)).toBe(true)
    expect(await decideQadi(LEVEL_GTE_3.qadi, LEVEL_2)).toBe(false)
    expect(evalNode(LEVEL_GTE_3.tree, [], [], LEVEL_2.level)).toBe(false)
  })
})
