// T-P6-21: only a union whose members are ALL number literal types is the number model; with any other member,
// `typeof x === "number" ? x : x.a` must not collapse to the number branch. Beside a record they are the number member of a
// sum (T-P6-109); beside a unique symbol the union is refused (TSL-E103).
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
