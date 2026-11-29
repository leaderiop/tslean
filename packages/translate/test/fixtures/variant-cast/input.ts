// T-FLOW-24: a union-arm projection `s as Circle` (variant narrowing by assertion) is the total unwrap of `x!`: the
// arm record where the value is that variant, a model failure where it is another. Each function is run in Node (this
// file is imported by `variant-cast.test.ts`) and, when it is extracted, in Lean.

export interface Circle {
  readonly _tag: "Circle"
  readonly r: number
}
export interface Square {
  readonly _tag: "Square"
  readonly s: number
}
export interface Tri {
  readonly _tag: "Tri"
  readonly b: number
  readonly h: number
}
export type Shape = Circle | Square
export type Shape3 = Circle | Square | Tri
/** A record of the `Circle` arm's shape that is not a member of `Shape`. */
export interface Round {
  readonly _tag: "Circle"
  readonly r: number
}
/** Two arms of one payload shape: a projection to the wrong arm would still type-check in Lean. */
export type Side = { readonly _tag: "L"; readonly v: number } | { readonly _tag: "R"; readonly v: number }
/** Another union that shares the `Circle` arm. */
export type Curvy = Circle | Tri

// --- the projections (each a converting row) ------------------------------------------------------------------

/** The arm's named type, then a field read. */
export const radius = (s: Shape): number => (s as Circle).r
/** The same, through arithmetic. */
export const area = (s: Shape): number => (s as Square).s * (s as Square).s
/** The arm written inline. */
export const inline = (s: Shape): number => (s as { readonly _tag: "Circle"; readonly r: number }).r
/** A union of three variants, projected to its third arm. */
export const tri = (s: Shape3): number => ((s as Tri).b * (s as Tri).h) / 2
/** A separately declared record of the arm's shape: the arm record, rebuilt as `Round`. */
export const round = (s: Shape): number => (s as Round).r
/** The projected record is the result. */
export const asCircle = (s: Shape): Circle => s as Circle
/** Two arms of one shape: only the `L` arm projects; an `R` value is a model failure (Node reads its `v`). */
export const left = (p: Side): number => (p as { readonly _tag: "L"; readonly v: number }).v
/** An optional union cast to an arm: the option unwrap, then the projection (two failures in sequence). */
export const optCast = (u: Shape | undefined): number => (u as Circle).r

// --- the refusal that stays (TSL-E512) ------------------------------------------------------------------------

/** A union cast to another union: no conversion. */
export const toUnion = (s: Shape): string => (s as Curvy)._tag
