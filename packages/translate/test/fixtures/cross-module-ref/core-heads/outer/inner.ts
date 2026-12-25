// T-P6-211: a record, so a codec, a union told apart by `typeof` and a record that holds it, so two types with a `deriving`
// clause, in a module whose namespace is inside the one of outer.ts.
import { BEq, Except, Repr } from "../outer.ts"

export interface Q {
  readonly n: number
}

export function viaExcept(q: Q): number {
  return Except(q.n)
}

export function viaRepr(x: string | number): number {
  return typeof x === "string" ? Repr(1) : x
}

export interface Holder {
  readonly held: string | number
}

export function viaBEq(h: Holder): number {
  return typeof h.held === "string" ? BEq(1) : h.held
}
