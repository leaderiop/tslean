/**
 * General predicate-tree corpus (INV-QD-018/021 tranche, CCR-EL-056): qadi's
 * real Predicate.ts `And`/`Or`/`Negate`/`Compare` shape — arbitrary-arity
 * `predicates: ReadonlyArray<Predicate>`, not the fixed-2 `All2`/`Any2` forms
 * `predicate-agreement.ts` was honestly scoped to ("the general tree walk
 * needs recursive corpus functions — recorded as the dialect's ELIR/1
 * candidate", CCR-EL-039/040). This closes that: PNode is a genuine N-ary
 * recursive tree, using CCR-EL-055's list-recursion template.
 *
 * `evalTree`'s And/Or reduce via `self.children.map(evalTree).every/some`
 * rather than recursing directly inside `.every()`/`.some()` (which real
 * qadi's own `dispatchPredicate` does): a spike found that shape's Lean
 * termination goal carries no membership hypothesis at all (`List.all`/
 * `List.any`'s own recursion-elaboration differs from `List.map`'s), an
 * open gap left for a future corpus invariant to justify closing — the
 * `.map` step here is CCR-EL-055's own already-proven mechanism, so this
 * still recurses through the unbounded fan-out, just via a proven route.
 */
export interface PNode {
  readonly tag: string // "true" | "false" | "compare" | "and" | "or" | "negate"
  readonly op: string // compare's CompareOp ("Eq" | "Neq" | "Gte" | "Lt"); unused otherwise
  readonly bound: number // compare's bound; unused otherwise
  readonly children: ReadonlyArray<PNode> // and/or's arbitrary-arity children; negate's single child; [] otherwise
}

export const evalTree = (self: PNode, field: number): boolean => {
  if (self.tag === "true") {
    return true
  }
  if (self.tag === "false") {
    return false
  }
  if (self.tag === "compare") {
    if (self.op === "Eq") {
      return self.bound === field
    }
    if (self.op === "Neq") {
      return self.bound !== field
    }
    if (self.op === "Gte") {
      return field >= self.bound
    }
    return field < self.bound
  }
  if (self.tag === "and") {
    const results = self.children.map((c) => evalTree(c, field))
    return results.every((r) => r === true)
  }
  if (self.tag === "or") {
    const results = self.children.map((c) => evalTree(c, field))
    return results.some((r) => r === true)
  }
  if (self.tag === "negate") {
    const results = self.children.map((c) => evalTree(c, field))
    const inner = results.some((r) => r === true)
    if (inner === true) {
      return false
    }
    return true
  }
  return false
}

/** INV-QD-021, generalized: one fragment per node, in evaluation order, for
 * ANY tree — not just the three fixed shapes `explainAll2`/`explainAny2`/
 * `explainNegate` covered. */
export const explainTree = (self: PNode): ReadonlyArray<string> => {
  const own = self.tag === "compare" ? [self.op] : [self.tag]
  const fromChildren = self.children.map((c) => explainTree(c)).flat()
  return [...own, ...fromChildren]
}
