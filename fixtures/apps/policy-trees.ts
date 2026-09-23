/**
 * Policy-chain corpus (INV-QD-018 trees tranche, CCR-EL-041): the recursive
 * OR-chain — qadi's nested-Or predicate tree in corpus form. evalChain walks
 * the left spine; the first satisfied leaf grants, an exhausted chain denies
 * (fail-closed). The differential harness
 * (tests/differential/policy-trees.differential.test.ts) anchors the
 * semantics to qadi's evaluatePredicate over the equivalent nested
 * Or(Compare, Or(...)) trees, op by op and bound by bound, including the
 * field == bound boundaries where Eq/Neq and Gte/Lt diverge.
 *
 * The chain is the minimal recursive shape the emitter lowers with
 * machine-checked termination: the leading undefined-guard hoists into the
 * signature-match (| none => false | some t' => body) and the decreasing
 * obligation discharges through the Option-nested sizeOf lemma — the ELIR/1
 * dialect item this corpus exists to exercise.
 */
export interface PChain {
  op: string // the leaf op: Eq | Neq | Gte | Lt
  bound: number
  left: PChain | undefined // the next link; undefined terminates the chain (deny)
}

export const evalChain = (t: PChain | undefined, field: number): boolean => {
  if (t === undefined) {
    return false
  }
  if (t.op === "Gte" && t.bound <= field) {
    return true
  }
  if (t.op === "Lt" && field < t.bound) {
    return true
  }
  if (t.op === "Eq" && field === t.bound) {
    return true
  }
  if (t.op === "Neq" && field !== t.bound) {
    return true
  }
  return evalChain(t.left, field)
}
