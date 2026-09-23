/**
 * Decision-fold corpus (INV-QD-005/018 decision tranche, CCR-EL-042): qadi's
 * policy-tree decision semantics in corpus form — the binary AllOf/AnyOf tree
 * over resolved leaves, deny by default.
 *
 * The leaves are the three base policies the differential drives against the
 * REAL qadi evaluate (tests/differential/evaluate-decision.differential.test.ts):
 * a permission-key held by the subject, a role key, and a level attribute
 * matched gte a bound. Composites fold exactly as qadi's evaluateNode does:
 * AllOf allows iff every child allows (short-circuit on the first deny),
 * AnyOf allows iff some child allows (short-circuit on the first allow), and
 * an absent child never grants — the fail-closed default.
 *
 * This is the first self-recursive fixture with TWO recursive fields: the
 * emitted decreasing template carries one sizeOf lemma per recursive field
 * and the multi-IH rec motive (CCR-EL-041's single-spine template generalized).
 */
export interface PNode {
  tag: string // "permission" | "role" | "levelGte" | "allOf" | "anyOf"
  key: string // permission or role key; unused by the other tags
  bound: number // levelGte bound; unused by the other tags
  left: PNode | undefined // first child (composites); undefined for leaves
  right: PNode | undefined // second child (composites); undefined for leaves
}

export const evalNode = (t: PNode | undefined, permissions: ReadonlyArray<string>, roles: ReadonlyArray<string>, level: number | undefined): boolean => {
  if (t === undefined) {
    return false
  }
  if (t.tag === "permission") {
    const hit = permissions.find((p) => p === t.key)
    if (hit !== undefined) {
      return true
    }
    return false
  }
  if (t.tag === "role") {
    const hit = roles.find((r) => r === t.key)
    if (hit !== undefined) {
      return true
    }
    return false
  }
  if (t.tag === "levelGte") {
    if (level === undefined) {
      return false
    }
    return level >= t.bound
  }
  if (t.tag === "allOf") {
    return evalNode(t.left, permissions, roles, level) && evalNode(t.right, permissions, roles, level)
  }
  if (t.tag === "anyOf") {
    return evalNode(t.left, permissions, roles, level) || evalNode(t.right, permissions, roles, level)
  }
  return false
}
