// T-FLOW-19: one end-to-end probe per conversion rule the `flow-conversions` fixture does not name: `result`,
// `thrown`, `slot` and `element`. Each is run in Node (this file is imported by the test) and, when extracted, in Lean
// (`flow-conversions.test.ts`). `NotedRule` has an optional `note` that `Rule` lacks, so landing one at the other is
// the field-by-field rebuild that drops it.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export interface Slot {
  readonly inner?: string
  readonly n: number
}

// --- result: `return v` and a lambda's expression body land at the enclosing function's declared result ----------

export function resultRule(nr: NotedRule): Rule {
  return nr
}

export function resultLambda(nr: NotedRule): Rule {
  const f = (): Rule => nr
  return f()
}

// --- thrown: `throw v` lands at the function's declared thrown type --------------------------------------------
// The thrown type of a function is the type of what it throws (a function throwing two distinct types is refused,
// TSL-E240), so in extracted programs the thrown conversion is the identity; the test also re-targets the thrown type
// of the extracted TSIR to prove the rule converts.

export function thrownRule(nr: NotedRule, n: number): number {
  if (n > 0) throw nr
  return n
}

/** The thrown operand is the non-null unwrap of an option: the unwrap, then the throw. */
export function thrownUnwrap(nr: NotedRule | undefined): number {
  throw nr!
}

// --- slot: a field of a conditional spread lands at the merged record's slot (optional slot: `Option T`) --------------

export function slotCond(s: string, n: number): Slot {
  const o: Slot = { n, ...(n > 0 ? { inner: s } : {}) }
  return o
}

// --- element: an array-literal item and an array spread land at the element type of an optional-element array -------

export function elementItem(s: string): (string | undefined)[] {
  return [s, undefined]
}

export function elementSpread(xs: string[]): (string | undefined)[] {
  const ys: (string | undefined)[] = [...xs]
  return ys
}
