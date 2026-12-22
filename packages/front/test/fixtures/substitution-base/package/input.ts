// T-P6-65: a package callee whose parameter is a substitution over its constrained type parameter. Inside, the callee knows the value as a `Rec`.
import * as s from "tsl-shapes"

type Xs = readonly number[]

/** Refused TSL-E305: an array lands at the record `Rec` of the constraint. */
export const direct = (xs: Xs): number => s.direct<Xs>(xs)
export const orNone = (xs: Xs): number => s.orNone<Xs>({ v: xs })
export const lazy = (xs: Xs): number => s.lazy<Xs>(() => xs)
/** The same with a function the type mapper refuses (a symbol parameter), related by its checker type. */
export const lazySymbol = (xs: Xs): number => s.lazy<Xs>((k?: symbol) => xs)
/** Accepted: a record at a member of a union. */
export const either = (n: number): number => s.either<{ readonly a: number }>({ v: { a: n }, t: 1 })
