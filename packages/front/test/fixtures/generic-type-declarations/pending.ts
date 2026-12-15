// T-P6-13: an instantiation first met while the tagged union that claims it is still pending in the alias pass (T-P2-77).
// `H` is mapped before `Res` is collected: its field `Ok<number>` must still be the union's variant record `ResOk`, never
// a record `Ok__num` of its own that `toRes` would then return as a `Res`.
export type H = { readonly r: Ok<number> }

export interface Ok<T> {
  readonly _tag: "ok"
  readonly v: T
}
export interface Err {
  readonly _tag: "err"
  readonly e: string
}
export type Res = Ok<number> | Err

export function fromH(h: H): number {
  return h.r.v
}

export function toRes(h: H): Res {
  return h.r
}
