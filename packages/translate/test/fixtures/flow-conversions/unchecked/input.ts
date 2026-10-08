// T-FLOW-05, without `noUncheckedIndexedAccess`: `xs[i]` has the element type, so `const r = xs[i]` keeps the
// `Option` the read returns (`declaredIndexKeepsOption`), and the declared type of the local is a conversion of the
// ELEMENT under that option.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

/** The kept option holds a `NotedRule`; the local is declared `Rule` (the rebuild drops `note`). */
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
