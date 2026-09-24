/**
 * §93 pilot — INV-PILOT-011 (CCR-EL-060): qadi's real Decision.ts
 * `unionFields` — combining two policy nodes' field-visibility restrictions.
 * `VisibleFields = ReadonlyArray<string> | undefined`, where `undefined`
 * means "all fields visible" (unrestricted) — so the union of an
 * unrestricted side with anything is unrestricted (there is nothing left to
 * narrow), and the union of two restricted sides is the deduped, sorted
 * merge of both field lists. Getting this backwards (e.g. treating
 * `undefined` as "no fields visible") would silently over- or
 * under-disclose fields on a combined decision.
 *
 * Byte-faithful to real qadi's `unionFields`, including the `a === undefined
 * || b === undefined` combined guard (SUB-R-157) and the `[...new
 * Set([...a, ...b])].sort()` canonicalization (SUB-R-156, `.sort()`, new
 * this round).
 */
export type VisibleFields = ReadonlyArray<string> | undefined

export const unionFields = (a: VisibleFields, b: VisibleFields): VisibleFields => {
  if (a === undefined || b === undefined) return undefined
  return [...new Set([...a, ...b])].sort()
}
