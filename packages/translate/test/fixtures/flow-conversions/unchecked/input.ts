// T-FLOW-05, without `noUncheckedIndexedAccess`: `xs[i]` has the element type. Since T-P6-27 (ADR-EL-006 clause (e))
// that type is not evidence: `xs[i] as T` is refused TSL-E246 at the read, and `xs[i]!` unwraps the `Option` the read returns. A
// local declared at the element's own type holds that `Option` (T-P6-90); at another type it is refused TSL-E246.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

/** The option holds a `NotedRule`; the local is declared `Rule`: refused. */
export function keptDrop(xs: NotedRule[], i: number): string {
  const r: Rule = xs[i]
  if (r === undefined) return "missing"
  return r.condition
}

/** The element type itself: the identity case. */
export function keptSame(xs: Rule[], i: number): string {
  const r: Rule = xs[i]
  if (r === undefined) return "missing"
  return r.condition
}

/** `!` on a number index read (`xs[i]` is already a `number` here): the identity, the comment alone. */
export function bangPlain(xs: number[], i: number): number {
  return xs[i]!
}

/** `as` over a number index read (`xs[i]` is already a `number` here): the read unwraps itself, the cast is the comment (T-FLOW-16). */
export function castPlain(xs: number[], i: number): number {
  return xs[i] as number
}

/** The same for a record element: the local is the record, not the kept `Option` (the initialiser is a cast, not the read). */
export function castKept(xs: Rule[], i: number): string {
  const r = xs[i] as Rule
  return r.condition
}
