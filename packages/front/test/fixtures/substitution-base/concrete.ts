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
/** `NoInfer` is not distributed over a union: one absent value, not an option of an option; and the members of both sides. */
export function absent(x: NoInfer<Foo | undefined> | undefined): number {
  return x === undefined ? 0 : x.a
}
export function defaulted(x: NoInfer<Foo | undefined> = { a: 1 }): number {
  return x === undefined ? 0 : x.a
}
export function texts(x: NoInfer<readonly string[]> | string): number {
  return typeof x === "string" ? 0 : x.length
}
/** Record classes: the record of each holds its readonly fields alone. */
export class Rect {
  readonly w: number
  readonly h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
  }
  get area(): number {
    return this.w * this.h
  }
}
export class Side {
  readonly n!: number
  twice(): number {
    return this.n * 2
  }
}
export class CaseA {
  readonly k!: "a"
  readonly x!: number
}
export class CaseB {
  readonly k!: "b"
  readonly y!: number
}
/** Refused: the literal's own `area` or `twice` is an accessor or a method of the class, so the record would drop it. */
export function litResult(n: number): NoInfer<Rect> {
  return { w: n, h: 2, area: 7 }
}
export function litConst(n: number): number {
  const r: NoInfer<Rect> = { w: n, h: 2, area: 7 }
  return r.w
}
export function litInner(n: number): NoInfer<Rect | undefined> {
  return { w: n, h: 2, area: 7 }
}
export function litOuter(n: number): NoInfer<Rect> | undefined {
  return { w: n, h: 2, area: 7 }
}
export async function litAsync(n: number): Promise<NoInfer<Rect>> {
  return { w: n, h: 2, area: 7 }
}
export function litMethod(n: number): NoInfer<Side> {
  return { n, twice: () => 7 }
}
export type Case = CaseA | CaseB
export type Wide = { readonly k: "a"; readonly x: number; readonly z: number } | { readonly k: "b"; readonly y: number; readonly z: number }
/** Refused: the value's own `z` is no field of the class, whichever side is the substitution. */
export function wideTarget(n: number): NoInfer<Case> {
  const o = { k: "a" as const, x: n, z: 7 }
  return o
}
export function wideMake(n: number): NoInfer<Wide> {
  return n > 0 ? { k: "a", x: n, z: 1 } : { k: "b", y: n, z: 2 }
}
export function wideValue(n: number): Case {
  return wideMake(n)
}
