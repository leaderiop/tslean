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
import * as Effect from "effect/Effect"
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

const SUBJECTS: ReadonlyArray<SubjectSpec> = [
  { name: "empty", permissions: [], roles: [], level: undefined },
  { name: "perm-only", permissions: ["doc:read"], roles: [], level: undefined },
  { name: "role-only", permissions: [], roles: ["editor"], level: undefined },
  { name: "level-5", permissions: [], roles: [], level: 5 },
  { name: "level-3-boundary", permissions: [], roles: [], level: 3 },
  { name: "level-2-below", permissions: [], roles: [], level: 2 },
  { name: "full", permissions: ["doc:read"], roles: ["editor"], level: 5 },
]

interface PolicyCase {
  readonly name: string
  readonly qadi: Policy
  readonly tree: PNode
}

const POLICIES: ReadonlyArray<PolicyCase> = [
  { name: "HasPermission", qadi: P.hasPermission(permission("doc", "read")), tree: perm("doc:read") },
  { name: "HasRole", qadi: P.hasRole("editor"), tree: role("editor") },
  { name: "HasAttribute level gte 3", qadi: P.hasAttribute("level", M.gte(3)), tree: levelGte(3) },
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
    const empty = SUBJECTS[0]
    for (const policy of POLICIES) {
      const theirs = await decideQadi(policy.qadi, empty)
      expect(theirs, `${policy.name} x empty`).toBe(false)
      expect(evalNode(policy.tree, [], [], undefined), `${policy.name} x empty (corpus)`).toBe(false)
    }
  })

  it("boundary: level == bound grants, level == bound - 1 denies, and qadi agrees", async () => {
    const boundary = POLICIES[2]
    const at = SUBJECTS[4]
    const below = SUBJECTS[5]
    expect(await decideQadi(boundary.qadi, at)).toBe(true)
    expect(evalNode(boundary.tree, [], [], at.level)).toBe(true)
    expect(await decideQadi(boundary.qadi, below)).toBe(false)
    expect(evalNode(boundary.tree, [], [], below.level)).toBe(false)
  })
})
