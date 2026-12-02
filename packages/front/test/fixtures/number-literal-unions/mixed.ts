// T-P6-21: number literals mixed with a non-primitive member stay refused with the codes they had before this task: an
// object member (TSL-E117) or a unique symbol (TSL-E103). Only a union whose members are ALL number literal types is the
// number model; with any other member, `typeof x === "number" ? x : x.a` must not collapse to the number branch.
declare const uniqueSym: unique symbol

export function mixObj(x: 1 | 2 | { readonly a: number }): number {
  return typeof x === "number" ? x : x.a
}

export function mixOneObj(x: 1 | { readonly a: number }): number {
  return typeof x === "number" ? x : x.a
}

export function mixSym(x: 1 | 2 | typeof uniqueSym): boolean {
  return x === 1
}
