/** T-P6-158: a test `x._tag === "…"` on a value of a union that another field discriminates (`kind`, `ok`). It compares
 * the field `_tag` the value holds, never the discriminant. */

export type K =
  | { readonly kind: "x"; readonly _tag: string }
  | { readonly kind: "y"; readonly _tag: string }
  | { readonly kind: "o"; readonly _tag?: string }
  | { readonly kind: "l"; readonly _tag: "q" | "r" }
  | { readonly kind: "p"; readonly _tag: string | number }
  | { readonly kind: "u"; readonly _tag: string | null }
  | { readonly kind: "z" }
export type X = Extract<K, { readonly kind: "x" }>
export type O = Extract<K, { readonly kind: "o" }>
export type P = Extract<K, { readonly kind: "p" }>
export type U = Extract<K, { readonly kind: "u" }>
export type Flag = { readonly ok: true; readonly _tag: string } | { readonly ok: false; readonly _tag: string }
export interface Holder {
  readonly k: K
  readonly x?: X
}
/** `M` is a member of a union discriminated by `kind` and of one discriminated by `_tag`. */
export type M = { readonly kind: "m"; readonly _tag: "A" }
export type ByKind = M | { readonly kind: "n"; readonly _tag: string }
export type ByTag = M | { readonly _tag: "B"; readonly b: number }

function claimsX(k: K): k is X {
  return k.kind === "x" || k.kind === "y"
}

// The receivers: a local, a record field, a tuple member, an array element, each narrowed by the discriminant.
export function narrowed(k: K): boolean {
  return k.kind === "x" && k._tag === "q"
}
export function negated(k: K): boolean {
  return k.kind === "x" && k._tag !== "q"
}
export function reversed(k: K): boolean {
  return k.kind === "x" && "q" === k._tag
}
/** The literal is the discriminant's own value. */
export function discriminantText(k: K): boolean {
  return k.kind === "x" && k._tag === "x"
}
export function branches(k: K): string {
  if (k.kind === "x") return k._tag === "q" ? "xq" : "x"
  if (k.kind === "y") return k._tag === "q" ? "yq" : "y"
  return "n"
}
export function field(h: Holder): boolean {
  return h.k.kind === "x" && h.k._tag === "q"
}
export function member(t: readonly [number, K]): boolean {
  return t[1].kind === "x" && t[1]._tag === "q"
}
export function elem(ks: readonly K[]): number {
  let n = 0
  for (const k of ks) if (k.kind === "x" && k._tag === "q") n += 1
  return n
}
export function flag(f: Flag): boolean {
  return f.ok ? f._tag === "q" : f._tag === "r"
}
// The field `_tag` of the variant: optional, a union of literals, of primitive members, with `null`.
export function optionalField(k: K): boolean {
  return k.kind === "o" && k._tag === "q"
}
export function literals(k: K): boolean {
  return k.kind === "l" && k._tag === "q"
}
export function primitives(k: K): boolean {
  return k.kind === "p" && k._tag === "q"
}
export function nullable(k: K): boolean {
  return k.kind === "u" && k._tag === "q"
}
export function switched(k: K): number {
  if (k.kind !== "x") return 0
  switch (k._tag) {
    case "q":
      return 1
    case "x":
      return 2
    default:
      return 3
  }
}
export function elemAt(ks: readonly K[]): boolean {
  return ks[0] !== undefined && ks[0].kind === "x" && ks[0]._tag === "q"
}
export function present(k: K | undefined): boolean {
  return k !== undefined && k.kind === "x" && k._tag === "q"
}
export function chained(k: K | undefined): boolean {
  return k?.kind === "x" && k?._tag === "q"
}
// A value declared at a variant, present or not.
export function declared(x: X): boolean {
  return x._tag === "q"
}
export function declaredUndef(x: X | undefined): boolean {
  return x?._tag === "q"
}
export function declaredNull(x: X | null): boolean {
  return x?._tag === "q"
}
export function declaredBoth(x: X | null | undefined): boolean {
  return x?._tag === "q"
}
export function declaredNot(x: X | undefined): boolean {
  return x?._tag !== "q"
}
export function declaredOptionalField(o: O | undefined): boolean {
  return o?._tag === "q"
}
export function declaredPrimitives(p: P | undefined): boolean {
  return p?._tag === "q"
}
export function declaredNullable(u: U | undefined): boolean {
  return u?._tag === "q"
}
export function heldOption(h: Holder): boolean {
  return h.x?._tag === "q"
}
function made(tag: string): X {
  if (tag === "") throw new Error("empty")
  return { kind: "x", _tag: tag }
}
export function called(tag: string): boolean {
  return made(tag)._tag === "q"
}
// A predicate that claims `x` of a `y`: the model fails where the claim is wrong.
export function claimed(k: K): boolean {
  return claimsX(k) && k._tag === "q"
}
// A member two unions share.
export function sharedByKind(s: ByKind): boolean {
  return s.kind === "n" && s._tag === "A"
}
export function sharedByTag(s: ByTag): boolean {
  return s._tag === "A"
}
export function sharedTwice(s: ByTag): boolean {
  return s._tag === "A" && s._tag === "A"
}
export function sharedDeclared(m: M): boolean {
  return m._tag === "A"
}
