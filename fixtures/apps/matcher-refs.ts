/**
 * Matcher reference-tag walk corpus (INV-QD-011 tranche, CCR-EL-053): qadi's
 * Matcher.ts `referencesRef` walker in corpus form — the recursive query
 * "does this matcher tree read a given ValueRef kind (action/resource)
 * anywhere within it" that Evaluate.ts and the predicate translator both ask
 * *before* running a matcher (Matcher.ts's referencesAction/referencesResource
 * doc comments — INV-QD-011: an absent action must surface as the wiring
 * error it is, not silently resolve to undefined and read as a denial).
 *
 * MNode flattens Matcher's twelve tags into one recursive record: the three
 * ref-bearing leaves (Eq/Neq/Dominates) carry which ValueRef kind their ref
 * names; the five non-ref leaves (In/Exists/Gte/Lt/Contains) carry none; and
 * the four single-child composites (FieldMatch/SomeMatch/EveryMatch/Size) —
 * which all recurse into exactly one nested matcher, `walk(m.matcher)` in the
 * real qadi source — collapse to one "wrap" tag, since referencesTag treats
 * all four identically: pass the question straight through to the child.
 */
export interface MNode {
  tag: string // "eq" | "neq" | "dominates" | "wrap" | any other value = a non-ref leaf
  refTag: string // which ValueRef kind an "eq"/"neq"/"dominates" node's ref names; unused otherwise
  inner: MNode | undefined // the wrapped child; defined only for "wrap"
}

export const referencesTag = (m: MNode | undefined, leafTag: string): boolean => {
  if (m === undefined) {
    return false
  }
  if (m.tag === "eq") {
    return m.refTag === leafTag
  }
  if (m.tag === "neq") {
    return m.refTag === leafTag
  }
  if (m.tag === "dominates") {
    return m.refTag === leafTag
  }
  if (m.tag === "wrap") {
    return referencesTag(m.inner, leafTag)
  }
  return false
}
