/**
 * INV-QD-018 differential — the corpus predicate-agreement semantics vs the
 * REAL qadi `evaluatePredicate` (Predicate.ts's reference row interpreter).
 *
 * INV-QD-018 is qadi's own differential invariant ("the two interpreters
 * agree, row by row"); this harness runs it from the corpus side: our leaf
 * and composition semantics are driven against qadi's `evaluatePredicate`
 * for every op, bound, and field in a deterministic grid, including the
 * boundaries (field == bound) where Gte/Lt and Eq/Neq diverge.
 *
 * Role alignment (verified against Predicate.ts's dispatchCompare): qadi's
 * Compare compares `row[column]` (value) against `node.value` (against), so
 * our `bound` plays qadi's Compare.value and our `field` plays the row's
 * column value. All four ops then agree by construction — which is what the
 * test asserts rather than assumes.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-018, from
 * qadi/spec/invariants.md.
 */
import { describe, expect, it } from "vitest"
import {
  compileLeaf,
  evalMatcher,
  runAll2,
  runAny2,
  runNegate,
  type Compare,
  type CompareOp,
} from "../../fixtures/apps/predicate-agreement.ts"
import { evaluatePredicate } from "../../../qadi/packages/core/src/Predicate"

const OPS: CompareOp[] = ["Eq", "Neq", "Gte", "Lt"]
const BOUNDS = [0, 1, 2, 3, 5]
const FIELDS = [0, 1, 2, 3, 5]

function qadiCompare(c: Compare): Record<string, unknown> {
  return { _tag: "Compare", column: "f", op: c.op, value: c.bound }
}

describe("INV-QD-018 differential: corpus predicate semantics vs real qadi evaluatePredicate", () => {
  it("the leaf comparison agrees with real qadi for every op, bound, and field", () => {
    for (const op of OPS) {
      for (const bound of BOUNDS) {
        for (const field of FIELDS) {
          const qadi = evaluatePredicate(qadiCompare({ op, bound }) as never, { f: field })
          const corpus = evalMatcher({ op, bound }, field)
          if (qadi !== corpus) {
            expect.fail(
              `LEAF DIVERGENCE op=${op} bound=${bound} field=${field}: qadi=${qadi} corpus=${corpus}`,
            )
          }
        }
      }
    }
  })

  it("All2 agrees with real qadi And for every op pair, bound pair, and field", () => {
    for (const op of OPS) {
      for (const bound of BOUNDS) {
        for (const field of FIELDS) {
          const p: Compare = { op, bound }
          const q: Compare = { op: "Gte", bound: 2 }
          const qadi = evaluatePredicate(
            { _tag: "And", predicates: [qadiCompare(p), qadiCompare(q)] } as never,
            { f: field },
          )
          const corpus = runAll2(compileLeaf(p), compileLeaf(q), field)
          if (qadi !== corpus) {
            expect.fail(`ALL2 DIVERGENCE op=${op} bound=${bound} field=${field}: qadi=${qadi} corpus=${corpus}`)
          }
        }
      }
    }
  })

  it("Any2 agrees with real qadi Or for every op pair, bound pair, and field", () => {
    for (const op of OPS) {
      for (const bound of BOUNDS) {
        for (const field of FIELDS) {
          const p: Compare = { op, bound }
          const q: Compare = { op: "Lt", bound: 3 }
          const qadi = evaluatePredicate(
            { _tag: "Or", predicates: [qadiCompare(p), qadiCompare(q)] } as never,
            { f: field },
          )
          const corpus = runAny2(compileLeaf(p), compileLeaf(q), field)
          if (qadi !== corpus) {
            expect.fail(`ANY2 DIVERGENCE op=${op} bound=${bound} field=${field}: qadi=${qadi} corpus=${corpus}`)
          }
        }
      }
    }
  })

  it("Negate agrees with real qadi Negate for every op, bound, and field", () => {
    for (const op of OPS) {
      for (const bound of BOUNDS) {
        for (const field of FIELDS) {
          const p: Compare = { op, bound }
          const qadi = evaluatePredicate(
            { _tag: "Negate", predicate: qadiCompare(p) } as never,
            { f: field },
          )
          const corpus = runNegate(compileLeaf(p), field)
          if (qadi !== corpus) {
            expect.fail(
              `NEGATE DIVERGENCE op=${op} bound=${bound} field=${field}: qadi=${qadi} corpus=${corpus}`,
            )
          }
        }
      }
    }
  })
})
