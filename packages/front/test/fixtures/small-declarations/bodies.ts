/** Only a type has no effect. */
export function withEnum(n: number): number {
  enum E { A = 3 }
  return E.A + n
}
export function withConstEnum(n: number): number {
  const enum E { A = 3 }
  return E.A + n
}
export function withClass(n: number): number {
  class C { readonly x: number = 1 }
  return new C().x + n
}
export function withFunction(n: number): number {
  function inner(): number { return n }
  return inner()
}
export function withType(n: number): number {
  type T = number
  const t: T = n
  return t
}
/** The type is accepted, the claim about it is judged as everywhere. */
export function withAny(n: number): number {
  type T = { readonly a: any }
  const t: T = { a: n }
  return t.a
}
