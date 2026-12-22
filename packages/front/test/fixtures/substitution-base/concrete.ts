// T-P6-65: `NoInfer` over a concrete object, union or array type is that type: the TSIR is `erased.ts`'s, refusals included.
export type Foo = { readonly a: number }
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export type Held = NoInfer<{ readonly t: "x"; readonly n: number } | { readonly t: "y" }>
export function held(x: Held): number {
  return x.t === "x" ? x.n : 0
}
export function area(s: NoInfer<Shape>): number {
  switch (s.k) {
    case "a":
      return s.n
    case "b":
      return s.s.length
  }
}
export function maybe(x: NoInfer<number | undefined>): number {
  return x ? x + 1 : 0
}
export function field(x: NoInfer<Foo | undefined>): number {
  return x?.a ?? 0
}
export function total(xs: NoInfer<readonly Foo[]>): number {
  let n = 0
  for (const x of xs) n += x.a
  return n
}
export function tag(x: NoInfer<string | number>): string {
  return typeof x === "string" ? x : "n"
}
export function bump(foo: NoInfer<Foo>): NoInfer<Foo> {
  return { ...foo, a: foo.a + 1 }
}
/** Refused: a write through an alias. */
export function alias(): number {
  const p: number[] = []
  const q: NoInfer<number[]> = p
  q.push(1)
  return p.length
}
/** Refused: the result would lose the field `b` its declared type does not have. */
export function narrow(w: NoInfer<{ readonly a: number; readonly b: string }>): { readonly a: number; readonly z?: string } {
  return w
}
/** Refused: object identity. */
export function same(x: NoInfer<Foo>, y: NoInfer<Foo>): boolean {
  return x === y
}
