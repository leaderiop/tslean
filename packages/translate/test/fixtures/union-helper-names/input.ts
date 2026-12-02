// T-P2-93: discriminated unions whose tags spell a declaration the union itself gets: one of its helpers (`tsTag`,
// `tsAs_<tag>`) or a name Lean declares with every inductive (`rec`, `casesOn`, …; `below`, `brecOn`, `rec_<n>`, … for
// a recursive one).

/** The T-P2-79 probe: a variant tagged `tsTag`, the union's tag function (and `tsTag'`, its first fresh spelling). */
export type TagFn = { readonly kind: "Option"; readonly m: number } | { readonly kind: "tsTag"; readonly t: number } | { readonly kind: "tsTag'"; readonly u: number }

export function tagFnValue(x: TagFn): number {
  if (x.kind === "tsTag") return x.t
  if (x.kind === "tsTag'") return x.u + 10
  return x.m + 20
}

export function tagFnTag(x: TagFn): string {
  return x.kind
}

export function makeTsTag(n: number): TagFn {
  return { kind: "tsTag", t: n }
}

/** A variant tagged `tsAs_x` next to a variant `x`: the constructor of the one is the narrowing to the other. */
export type AsPair = { readonly kind: "x"; readonly p: number } | { readonly kind: "tsAs_x"; readonly q: number }

export function asPairValue(x: AsPair): number {
  if (x.kind === "x") return x.p
  return x.q * 2
}

export function asPairTag(x: AsPair): string {
  return x.kind
}

/** Tags spelling every name Lean declares with a non-recursive inductive, and `rec'` (the first fresh spelling of
 * `rec`). */
export type Derived =
  | { readonly kind: "rec"; readonly a: number }
  | { readonly kind: "rec'"; readonly b: number }
  | { readonly kind: "recOn"; readonly c: number }
  | { readonly kind: "casesOn"; readonly d: number }
  | { readonly kind: "noConfusion"; readonly e: number }
  | { readonly kind: "noConfusionType"; readonly f: number }
  | { readonly kind: "ctorIdx"; readonly g: number }
  | { readonly kind: "ctorElim"; readonly h: number }
  | { readonly kind: "ctorElimType"; readonly i: number }
  | { readonly kind: "_sizeOf_1"; readonly j: number }
  | { readonly kind: "_sizeOf_inst"; readonly k: number }

export function derivedValue(x: Derived): number {
  switch (x.kind) {
    case "rec":
      return x.a
    case "rec'":
      return x.b + 100
    case "recOn":
      return x.c + 200
    case "casesOn":
      return x.d + 300
    case "noConfusion":
      return x.e + 400
    case "noConfusionType":
      return x.f + 500
    case "ctorIdx":
      return x.g + 600
    case "ctorElim":
      return x.h + 700
    case "ctorElimType":
      return x.i + 800
    case "_sizeOf_1":
      return x.j + 900
    case "_sizeOf_inst":
      return x.k + 1000
  }
}

export function derivedTag(x: Derived): string {
  return x.kind
}

export function makeRec(n: number): Derived {
  return { kind: "rec", a: n }
}

/** A recursive union (nested through an array and an optional field): Lean also declares `below`, `brecOn` and, per
 * nested occurrence, `rec_<n>`, `below_<n>`, `brecOn_<n>` and `_sizeOf_<n>`. */
export type Tree =
  | { readonly kind: "below"; readonly n: number }
  | { readonly kind: "brecOn"; readonly kids: readonly Tree[] }
  | { readonly kind: "rec_1"; readonly next?: Tree }
  | { readonly kind: "below_1"; readonly n: number }
  | { readonly kind: "brecOn_2"; readonly n: number }
  | { readonly kind: "_sizeOf_2_eq"; readonly n: number }

export function treeValue(t: Tree): number {
  switch (t.kind) {
    case "below":
      return t.n
    case "brecOn":
      return t.kids.length + 10
    case "rec_1":
      return t.next === undefined ? 20 : 21
    case "below_1":
      return t.n + 30
    case "brecOn_2":
      return t.n + 40
    case "_sizeOf_2_eq":
      return t.n + 50
  }
}

export function treeTag(t: Tree): string {
  return t.kind
}
