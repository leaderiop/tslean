// T-P2-79: discriminated unions whose tags spell a name the emitted narrowing could bind.

/** The T-P2-51 probe: a variant tagged `v`, the binder the `tsAs_` matchers used. */
export type Bad = { readonly kind: "UP"; readonly z: number } | { readonly kind: "v"; readonly w: number }

export function badValue(b: Bad): number {
  if (b.kind === "v") return b.w
  return b.z
}

export function badTag(b: Bad): string {
  return b.kind
}

export function makeV(n: number): Bad {
  return { kind: "v", w: n }
}

/** A tag `_`: the Lean hole, quoted as a constructor. */
export type Hole = { readonly kind: "_"; readonly a: number } | { readonly kind: "x"; readonly b: number }

export function holeValue(h: Hole): number {
  if (h.kind === "_") return h.a
  return h.b * 10
}

/** Tags spelling the fallback binders as well as `v`: the binder skips every constructor name of its union. */
export type Primes = { readonly kind: "v"; readonly p: number } | { readonly kind: "v'"; readonly q: number } | { readonly kind: "v''"; readonly r: number }

export function primesValue(x: Primes): number {
  switch (x.kind) {
    case "v":
      return x.p
    case "v'":
      return x.q + 100
    case "v''":
      return x.r + 200
  }
}

/** Tags that name the `Option` constructors the narrowing's arms build. */
export type Opt = { readonly kind: "some"; readonly m: number } | { readonly kind: "none"; readonly n: number }

export function optValue(o: Opt): number {
  if (o.kind === "some") return o.m
  return o.n - 1
}

/** Tags that name the `Option` type and the heads of the dotted names the helpers mention: the `TsLean` library (the tag
 * type and the tag terms) and the Lean root of every qualified reference. */
export type Shadow = { readonly kind: "Option"; readonly m: number } | { readonly kind: "TsLean"; readonly n: number } | { readonly kind: "TsLeanCorpus"; readonly o: number }

export function shadowValue(s: Shadow): number {
  if (s.kind === "Option") return s.m
  if (s.kind === "TsLean") return s.n + 10
  return s.o + 20
}

export function shadowTag(s: Shadow): string {
  return s.kind
}
