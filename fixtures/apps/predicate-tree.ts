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
 * qadi's own `dispatchPredicate` does). `evalTreeDirect` (CCR-EL-059) closes
 * that gap: a spike had found the direct shape's Lean termination goal
 * carries no membership hypothesis at all (`sizeOf c < sizeOf self` with
 * nothing relating `c` to `self.children` in context — `List.all`/`List.any`'s
 * own WF-recursion elaboration differs from `List.map`'s). The fix is
 * `List.attach`: it carries the membership proof inside each element's own
 * subtype (`{x // x ∈ l}`), so the emitter rewrites a direct
 * `.every()`/`.some()` recursive call to `.attach.all/any (fun p => f p.1
 * ...)` before emission — same runtime behavior (`List.attach` erases to the
 * identity at runtime), a different, verifiable Lean definition.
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

/** CCR-EL-059: the same evaluation, but And/Or/Negate recurse DIRECTLY
 * inside `.every()`/`.some()` — no intermediate `.map()` — matching real
 * qadi's own `dispatchPredicate` shape exactly (`p.predicates.every((inner)
 * => evaluatePredicate(inner, row))` / `.some(...)`, Predicate.ts). */
export const evalTreeDirect = (self: PNode, field: number): boolean => {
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
    return self.children.every((c) => evalTreeDirect(c, field))
  }
  if (self.tag === "or") {
    return self.children.some((c) => evalTreeDirect(c, field))
  }
  if (self.tag === "negate") {
    const inner = self.children.some((c) => evalTreeDirect(c, field))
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
