// T-P2-54: a plain `kind` union's common field read without narrowing, and an
// object literal whose tag is a union-typed value.
export type U = { readonly kind: "a"; readonly x: number } | { readonly kind: "b"; readonly x: number }

export const common = (u: U): number => u.x
export const commonElem = (u: U): number => u["x"]

export const build = (b: boolean, n: number): number => {
  const t: "a" | "b" = b ? "a" : "b"
  const u: U = { kind: t, x: n }
  return u.kind === "a" ? u.x : -u.x
}
