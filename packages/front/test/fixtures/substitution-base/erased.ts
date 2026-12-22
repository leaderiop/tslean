// T-P6-65: `concrete.ts` with every `NoInfer` erased.
export type Foo = { readonly a: number }
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export type Held = { readonly t: "x"; readonly n: number } | { readonly t: "y" }
export function held(x: Held): number {
  return x.t === "x" ? x.n : 0
}
export function area(s: Shape): number {
  switch (s.k) {
    case "a":
      return s.n
    case "b":
      return s.s.length
  }
}
export function maybe(x: number | undefined): number {
  return x ? x + 1 : 0
}
export function field(x: Foo | undefined): number {
  return x?.a ?? 0
}
export function total(xs: readonly Foo[]): number {
  let n = 0
  for (const x of xs) n += x.a
  return n
}
export function tag(x: string | number): string {
  return typeof x === "string" ? x : "n"
}
export function bump(foo: Foo): Foo {
  return { ...foo, a: foo.a + 1 }
}
/** Refused: a write through an alias. */
export function alias(): number {
  const p: number[] = []
  const q: number[] = p
  q.push(1)
  return p.length
}
/** Refused: the result would lose the field `b` its declared type does not have. */
export function narrow(w: { readonly a: number; readonly b: string }): { readonly a: number; readonly z?: string } {
  return w
}
/** Refused: object identity. */
export function same(x: Foo, y: Foo): boolean {
  return x === y
}
