// T-P6-152: a conditional whose arms are one variant of a tagged union, `null` and `undefined`. The checker gives the
// conditional the variant and the nils (`{ _tag: "A" } | null | undefined`) and a conditional between the two nils
// `null | undefined`, which no value type of the model holds; the value is one of the declared type.

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type NU = U | null | undefined
export type Own = { readonly k: "x"; readonly n: number } | { readonly k: "y"; readonly s: string } | null | undefined
export interface Holder {
  readonly u: U | null | undefined
}

// The nils in the inner conditional, after the variant.
export const inner = (n: number): U | null | undefined => (n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined)
export const innerSwapped = (n: number): U | null | undefined => (n > 0 ? { _tag: "B", b: "bee" } : n === 0 ? undefined : null)
// The nils in the inner conditional, before the variant.
export const nilsFirst = (n: number): U | null | undefined => (n <= 0 ? (n === 0 ? null : undefined) : { _tag: "A", a: n })
// One nil in the outer arm, the other beside the variant.
export const outerNull = (n: number): U | null | undefined => (n === 0 ? null : n > 0 ? { _tag: "A", a: n } : undefined)
export const outerUndef = (n: number): U | null | undefined => (n === 0 ? undefined : n > 0 ? { _tag: "A", a: n } : null)
// The variant last in the inner conditional: its first arm is a nil, but it does not hold only nils.
export const variantLast = (n: number): U | null | undefined => (n === 0 ? null : n < 0 ? undefined : { _tag: "A", a: n })
// The conditional of the nils two levels down.
export const deep = (n: number): U | null | undefined =>
  n > 1 ? { _tag: "A", a: n } : n > 0 ? { _tag: "A", a: 0 } : n === 0 ? null : undefined
// Three nils in the inner conditional.
export const threeNils = (n: number): U | null | undefined => (n > 0 ? { _tag: "A", a: n } : n === 0 ? null : n < -1 ? null : undefined)
export const threeNilsFirst = (n: number): U | null | undefined => (n > 0 ? { _tag: "A", a: n } : n < 0 ? (n < -1 ? null : undefined) : null)
// Both variants: the checker's type is already the union.
export const bothVariants = (n: number): U | null | undefined =>
  n > 1 ? { _tag: "A", a: n } : n > 0 ? { _tag: "B", b: "bee" } : n === 0 ? null : undefined
// Aliases of the declared type (T-P6-139).
export const alias = (n: number): NU => (n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined)
export const own = (n: number): Own => (n > 0 ? { k: "x", n } : n === 0 ? null : undefined)

// The other places that give the declared type.
export function returned(n: number): U | null | undefined {
  return n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined
}
export function annotated(n: number): U | null | undefined {
  const u: U | null | undefined = n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined
  return u
}
const tagOf = (u: U | null | undefined): string => (u === null ? "null" : u === undefined ? "undefined" : u._tag)
export const argument = (n: number): string => tagOf(n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined)
export const field = (n: number): Holder => ({ u: n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined })
export const element = (n: number): readonly (U | null | undefined)[] => [n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined]

// A position of type `unknown`, which holds both nils without an option.
const kindOf = (x: unknown): string => (x === null ? "null" : x === undefined ? "undefined" : "value")
export const unknownArgument = (n: number): string => kindOf(n > 0 ? n : n === 0 ? null : undefined)

// Controls: no union, or a value that is already one.
export const numeric = (n: number): number | null | undefined => (n > 0 ? n : n === 0 ? null : undefined)
export const whole = (n: number, u: U): U | null | undefined => (n > 0 ? u : n === 0 ? null : undefined)
export const literal = (n: number): "x" | "y" | null | undefined => (n > 0 ? "x" : n === 0 ? null : undefined)
export const text = (n: number): string | null | undefined => (n > 0 ? "x" : n === 0 ? null : undefined)
export const literalField = (n: number): { readonly l: "x" | "y" | null | undefined } => ({ l: n > 0 ? "x" : n === 0 ? null : undefined })
// The inner conditional holds the union, not only the nils: it keeps its own type.
export const notOnlyNils = (n: number, u: U): U | null | undefined => (n > 1 ? { _tag: "A", a: n } : n === 0 ? null : n > 0 ? u : undefined)
// The same for an arm that is a nilable value: it may be a nil, but it is not one.
export const nilableArm = (n: number, u: U | null): U | null | undefined => (n > 1 ? undefined : n === 0 ? null : u)
