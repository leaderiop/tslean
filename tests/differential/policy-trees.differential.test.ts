/**
 * INV-QD-018 differential (trees tranche, CCR-EL-041) — the corpus recursive
 * OR-chain vs the REAL qadi `evaluatePredicate` over the equivalent nested
 * Or(Compare, Or(...)) predicate trees.
 *
 * The chain [c1, c2, ..., cn] maps structurally to qadi's
 * Or([c1', Or([c2', ... Or([cn'])])]): both walk leaves in order, grant on
 * the first satisfied leaf, and deny on exhaustion. The grid drives every op,
 * a bound sweep, and the field == bound boundaries where Eq/Neq and Gte/Lt
 * diverge, and asserts agreement row by row rather than assuming it.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-018, from
 * qadi/spec/invariants.md.
 */
import { describe, expect, it } from "vitest"
import { evalChain, type PChain } from "../../fixtures/apps/policy-trees.ts"
import { evaluatePredicate, type Predicate } from "../../../qadi/packages/core/src/Predicate"

const OPS = ["Eq", "Neq", "Gte", "Lt"] as const
const BOUNDS = [0, 1, 2, 3, 5]
const FIELDS = [0, 1, 2, 3, 5]

function qadiCompare(op: (typeof OPS)[number], bound: number): Predicate {
  return { _tag: "Compare", column: "f", op, value: bound }
}

function chainNode(op: (typeof OPS)[number], bound: number): PChain {
  return { op, bound, left: undefined }
}

/** Nested binary Or mirroring the chain's left-spine recursion. */
function nestedOr(ps: Predicate[]): Predicate {
  if (ps.length === 0) throw new Error("empty Or")
  if (ps.length === 1) return ps[0]
  const [head, ...rest] = ps
  return { _tag: "Or", predicates: [head, nestedOr(rest)] }
}

/** Link nodes into the left-spine chain the corpus evaluator walks. */
function linkChain(ns: PChain[]): PChain | undefined {
  if (ns.length === 0) return undefined
  const [head, ...rest] = ns
  return { ...head, left: linkChain(rest) }
}

function chainToPredicate(chain: PChain[]): Predicate {
  return nestedOr(chain.map((n) => qadiCompare(n.op as (typeof OPS)[number], n.bound)))
}
describe("INV-QD-018 differential (trees): corpus recursive OR-chain vs real qadi nested Or", () => {
  it("single-leaf chains agree with qadi Compare for every op, bound, and field", () => {
    for (const op of OPS) {
      for (const bound of BOUNDS) {
        for (const field of FIELDS) {
          const chain: PChain[] = [chainNode(op, bound)]
          const ours = evalChain(linkChain(chain), field)
          const theirs = evaluatePredicate(chainToPredicate(chain), { f: field })
          expect(ours, `${op} b=${bound} f=${field}`).toBe(theirs)
        }
      }
    }
  })

  it("two-leaf chains agree with qadi nested Or for every op pair, bound pair, and field", () => {
    for (const op1 of OPS) {
      for (const op2 of OPS) {
        for (const bound1 of [1, 3]) {
          for (const bound2 of [1, 3]) {
            for (const field of FIELDS) {
              const chain: PChain[] = [chainNode(op1, bound1), chainNode(op2, bound2)]
              const ours = evalChain(linkChain(chain), field)
              const theirs = evaluatePredicate(chainToPredicate(chain), { f: field })
              expect(ours, `${op1}/${op2} b=${bound1},${bound2} f=${field}`).toBe(theirs)
            }
          }
        }
      }
    }
  })

  it("four-leaf mixed-op chains agree with qadi nested Or across the boundary sweep", () => {
    for (const field of FIELDS) {
      const chain: PChain[] = [
        chainNode("Gte", field),
        chainNode("Lt", field + 1),
        chainNode("Eq", field + 2),
        chainNode("Neq", field + 1),
      ]
      const ours = evalChain(linkChain(chain), field)
      const theirs = evaluatePredicate(chainToPredicate(chain), { f: field })
      expect(ours, `boundary chain f=${field}`).toBe(theirs)
    }
  })

  it("grant-then-tail shape: a satisfied head makes the whole chain agree regardless of tail", () => {
    for (const field of FIELDS) {
      const tail = chainNode("Lt", 0) // never satisfiable at field >= 0
      for (const op of OPS) {
        const chain: PChain = { ...chainNode(op, field), left: tail }
        const ours = evalChain(chain, field)
        const theirs = evaluatePredicate(
          nestedOr([qadiCompare(op, field), qadiCompare("Lt", 0)]),
          { f: field },
        )
        expect(ours, `grant-head ${op} f=${field}`).toBe(theirs)
      }
    }
  })
})
