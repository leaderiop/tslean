/**
 * INV-QD-018 differential (predicate-tree tranche, CCR-EL-056) — the corpus
 * `evalTree` (a genuine N-ary tree, CCR-EL-055's list-recursion) vs the
 * REAL qadi `evaluatePredicate` over the equivalent `And`/`Or`/`Negate`/
 * `Compare` trees, with arbitrary-arity `And`/`Or` — not the fixed-pair
 * shapes `predicate-agreement.differential.test.ts` covers.
 *
 * Deterministic: fixed grids and trees, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-018, from
 * qadi/spec/invariants.md; Predicate.ts's own `And`/`Or`/`Negate` shape.
 */
import { describe, expect, it } from "vitest"
import { type PNode, evalTree as corpusEval, evalTreeDirect as corpusEvalDirect } from "../../fixtures/apps/predicate-tree.ts"
import { evaluatePredicate, type Predicate } from "../../../qadi/packages/core/src/Predicate.ts"

type CompareOp = "Eq" | "Neq" | "Gte" | "Lt"

function toPredicate(n: PNode): Predicate {
  switch (n.tag) {
    case "true": return { _tag: "True" }
    case "false": return { _tag: "False" }
    case "compare": return { _tag: "Compare", column: "f", op: n.op as CompareOp, value: n.bound }
    case "and": return { _tag: "And", predicates: n.children.map(toPredicate) }
    case "or": return { _tag: "Or", predicates: n.children.map(toPredicate) }
    case "negate": return { _tag: "Negate", predicate: toPredicate(n.children[0] as PNode) }
    default: throw new Error(`unknown tag ${n.tag}`)
  }
}

const compare = (op: CompareOp, bound: number): PNode => ({ tag: "compare", op, bound, children: [] })
const trueNode: PNode = { tag: "true", op: "", bound: 0, children: [] }
const falseNode: PNode = { tag: "false", op: "", bound: 0, children: [] }
const and = (children: ReadonlyArray<PNode>): PNode => ({ tag: "and", op: "", bound: 0, children })
const or = (children: ReadonlyArray<PNode>): PNode => ({ tag: "or", op: "", bound: 0, children })
const negate = (child: PNode): PNode => ({ tag: "negate", op: "", bound: 0, children: [child] })

const FIELDS = [0, 1, 2, 3, 5, 7, 10]

function agree(node: PNode, field: number): { ours: boolean; theirs: boolean } {
  return { ours: corpusEval(node, field), theirs: evaluatePredicate(toPredicate(node), { f: field }) }
}

function agreeDirect(node: PNode, field: number): { ours: boolean; theirs: boolean } {
  return { ours: corpusEvalDirect(node, field), theirs: evaluatePredicate(toPredicate(node), { f: field }) }
}

describe("INV-QD-018 differential: corpus N-ary evalTree vs real qadi evaluatePredicate", () => {
  it("True/False agree for every field", () => {
    for (const field of FIELDS) {
      expect(agree(trueNode, field).ours).toBe(agree(trueNode, field).theirs)
      expect(agree(falseNode, field).ours).toBe(agree(falseNode, field).theirs)
    }
  })

  it("an empty And/Or agrees with real qadi's vacuous truth/falsity", () => {
    for (const field of FIELDS) {
      const { ours: aOurs, theirs: aTheirs } = agree(and([]), field)
      expect(aOurs).toBe(aTheirs)
      const { ours: oOurs, theirs: oTheirs } = agree(or([]), field)
      expect(oOurs).toBe(oTheirs)
    }
  })

  it("a four-way And agrees with real qadi's arbitrary-arity And over every field", () => {
    const node = and([compare("Gte", 3), compare("Lt", 10), compare("Neq", 5), trueNode])
    for (const field of FIELDS) {
      const { ours, theirs } = agree(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })

  it("a five-way Or agrees with real qadi's arbitrary-arity Or over every field", () => {
    const node = or([compare("Eq", 0), compare("Eq", 2), compare("Eq", 4), compare("Eq", 6), compare("Eq", 8)])
    for (const field of FIELDS) {
      const { ours, theirs } = agree(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })

  it("Negate agrees with real qadi, including nested inside And", () => {
    const node = and([negate(compare("Gte", 5)), compare("Lt", 8)])
    for (const field of FIELDS) {
      const { ours, theirs } = agree(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })

  it("a mixed nested tree (Or of Ands of Negates, N-ary throughout) agrees with real qadi", () => {
    const node = or([
      and([compare("Gte", 2), compare("Lt", 4)]),
      and([negate(compare("Eq", 5)), compare("Gte", 5), compare("Lt", 9)]),
      compare("Eq", 100),
    ])
    for (const field of FIELDS) {
      const { ours, theirs } = agree(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })
})

describe("CCR-EL-059 differential: corpus evalTreeDirect (real qadi's own dispatchPredicate shape) vs real qadi evaluatePredicate", () => {
  it("True/False/empty-And/empty-Or agree for every field", () => {
    for (const field of FIELDS) {
      expect(agreeDirect(trueNode, field).ours).toBe(agreeDirect(trueNode, field).theirs)
      expect(agreeDirect(falseNode, field).ours).toBe(agreeDirect(falseNode, field).theirs)
      expect(agreeDirect(and([]), field).ours).toBe(agreeDirect(and([]), field).theirs)
      expect(agreeDirect(or([]), field).ours).toBe(agreeDirect(or([]), field).theirs)
    }
  })

  it("a four-way And (direct .every() recursion) agrees with real qadi's dispatchPredicate And", () => {
    const node = and([compare("Gte", 3), compare("Lt", 10), compare("Neq", 5), trueNode])
    for (const field of FIELDS) {
      const { ours, theirs } = agreeDirect(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })

  it("a five-way Or (direct .some() recursion) agrees with real qadi's dispatchPredicate Or", () => {
    const node = or([compare("Eq", 0), compare("Eq", 2), compare("Eq", 4), compare("Eq", 6), compare("Eq", 8)])
    for (const field of FIELDS) {
      const { ours, theirs } = agreeDirect(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })

  it("a mixed nested tree (Or of Ands of Negates) agrees with real qadi, exercising attach-recursion at multiple levels", () => {
    const node = or([
      and([compare("Gte", 2), compare("Lt", 4)]),
      and([negate(compare("Eq", 5)), compare("Gte", 5), compare("Lt", 9)]),
      compare("Eq", 100),
    ])
    for (const field of FIELDS) {
      const { ours, theirs } = agreeDirect(node, field)
      expect(ours, `field=${field}`).toBe(theirs)
    }
  })
})
