// T-P6-28 (from T-P0-65): a generic instantiated at type arguments whose
// instance key used to carry a `#` (a declared record, a union, an array of
// records, a string literal holding `#`), so the instance id was not a DeclId.
interface Rule {
  readonly a: number
}

type Shape = { readonly kind: "circle"; readonly r: number } | { readonly kind: "square"; readonly w: number }

export const idg = <T,>(x: T): T => x

export function useRule(r: Rule): Rule {
  return idg<Rule>(r)
}

export function useShape(s: Shape): Shape {
  return idg(s)
}

export function useRules(rs: readonly Rule[]): readonly Rule[] {
  return idg(rs)
}

export function useHash(t: "a#b"): "a#b" {
  return idg<"a#b">(t)
}
