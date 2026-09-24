/**
 * INV-QD-011/018 differential (matcher-eval tranche, CCR-EL-054) — the
 * corpus `evaluateMExpr` (whose "some"/"every" cases recurse *inside* a
 * `.some()`/`.every()` callback) vs the REAL qadi `evaluateMatcher` over
 * the equivalent `gte`/`someMatch`/`everyMatch` matcher trees.
 *
 * `toMExpr` maps a real `gte`/`someMatch`/`everyMatch` `Matcher` onto the
 * corpus `MExpr` shape. Real qadi's `Gte` compares a single resolved
 * `value: unknown`; the differential drives it the same way the corpus
 * does — by resolving each array element individually via `eq`'s sibling
 * `Gte` leaf against a scalar, and driving `someMatch`/`everyMatch`
 * against a real array attribute — so the two sides are asking the exact
 * same question, just through their own native call shapes.
 *
 * Deterministic: fixed grids, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-011/018, from Matcher.ts's
 * SomeMatch/EveryMatch doc comments (Matcher.ts, "the everyMatch vacuous
 * truth on `[]`" note in particular).
 */
import { describe, expect, it } from "vitest"
import { type MExpr, evaluateMExpr } from "../../fixtures/apps/matcher-eval.ts"
import { makeSubjectId } from "../../../qadi/packages/core/src/Identity.ts"
import {
  evaluateMatcher as realEvaluateMatcher,
  everyMatch,
  gte,
  type Matcher,
  type MatcherContext,
  someMatch,
} from "../../../qadi/packages/core/src/Matcher.ts"

const CONTEXT: MatcherContext = {
  subject: {},
  subjectId: makeSubjectId("s1"),
  resource: undefined,
  action: undefined,
}

function gteMExpr(bound: number): MExpr {
  return { tag: "gte", bound, inner: undefined }
}
function someMExpr(bound: number, inner: MExpr): MExpr {
  return { tag: "some", bound, inner }
}
function everyMExpr(bound: number, inner: MExpr): MExpr {
  return { tag: "every", bound, inner }
}

const GRIDS: ReadonlyArray<ReadonlyArray<number>> = [[], [1], [5], [1, 2], [1, 2, 5], [3, 3, 3], [0, 1, 2, 3, 4]]
const BOUNDS = [0, 1, 3, 5]

describe("INV-QD-011/018 differential: corpus evaluateMExpr (HOF-nested recursion) vs real qadi evaluateMatcher", () => {
  it("someMatch(gte(b)) agrees with real qadi over every grid and bound", () => {
    for (const bound of BOUNDS) {
      for (const values of GRIDS) {
        const m: Matcher = someMatch(gte(bound))
        const node = someMExpr(bound, gteMExpr(bound))
        const ours = evaluateMExpr(node, values)
        const theirs = realEvaluateMatcher(m, values, CONTEXT)
        expect(ours, `some/gte b=${bound} vs=${JSON.stringify(values)}`).toBe(theirs)
      }
    }
  })

  it("everyMatch(gte(b)) agrees with real qadi over every grid and bound, including the vacuous-true empty case", () => {
    for (const bound of BOUNDS) {
      for (const values of GRIDS) {
        const m: Matcher = everyMatch(gte(bound))
        const node = everyMExpr(bound, gteMExpr(bound))
        const ours = evaluateMExpr(node, values)
        const theirs = realEvaluateMatcher(m, values, CONTEXT)
        expect(ours, `every/gte b=${bound} vs=${JSON.stringify(values)}`).toBe(theirs)
      }
    }
  })

  // NOT tested here: stacking a second real composite (e.g.
  // someMatch(everyMatch(gte(b)))) on a flat number[] outer array. Real
  // qadi's SomeMatch hands each OUTER ELEMENT — a bare scalar — to the
  // inner EveryMatch, whose own `Array.isArray` guard then denies every
  // scalar unconditionally; a genuine two-composite differential would need
  // a real number[][] value, which this corpus's flat `ReadonlyArray<number>`
  // shape does not model. The corpus's OWN two-level pass-through (does the
  // recursive call still reach correctly through two nested HOF callbacks)
  // is instead proved structurally in Lean — MatcherEval.lean's
  // eval_some_unfolds/eval_every_unfolds hold for an arbitrary `inner`, at
  // any nesting depth, not just one level — so it is not re-argued here
  // against a real-qadi shape that would not actually agree.
})
