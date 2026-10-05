// T-FLOW-06: value arguments through the opaque external. `concat`'s array argument of another element type is no row of
// the facade (the row appends an array of the receiver's element type), so it is the signature-keyed external
// `ext_es_ReadonlyArray_prototype_concat`: its array argument lands in the result at the catalogue's calling type
// (`valueArgs`). An external is no part of a Lean probe file, so this module is translated and read, not run.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

/** `NotedRule[]` narrows to the `Rule[]` result: converts element-wise. */
export const concatNarrow = (xs: readonly Rule[], ns: readonly NotedRule[]): readonly Rule[] => xs.concat(ns)

/** `Rule[]` widens to the `NotedRule[]` result: refused (the argument is no exact value). */
export const concatWiden = (ns: readonly NotedRule[], xs: readonly Rule[]): readonly NotedRule[] => ns.concat(xs)
