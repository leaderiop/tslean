// T-P6-65: a substitution type (`NoInfer<T>`) maps through its base type parameter's binding, and the monomorphizer unifies it as its base.
export type Foo = { readonly a: number }

/** `NoInfer<T>` in a generic function's body. */
export function keep<T>(value: T): T {
  const kept: NoInfer<T> = value
  return kept
}
export function keepNumber(n: number): number {
  return keep(n)
}

/** `NoInfer<T>` as a parameter beside the one `T` is inferred from. */
export function second<T>(first: T, other: NoInfer<T>): T {
  return other
}
export function secondNumber(a: number): number {
  return second(a, 2)
}

/** As a union member, a field and below a readonly array. */
export function orElse<T>(first: T, other: NoInfer<T> | undefined): T {
  return other === undefined ? first : other
}
export function orElseNumber(n: number): number {
  return orElse(n, undefined)
}
export function unbox<T>(first: T, box: { readonly v: NoInfer<T> }): T {
  return box.v
}
export function unboxNumber(n: number): number {
  return unbox(n, { v: 2 })
}
export function lastOf<T>(rest: NoInfer<readonly T[]>, other: T): T {
  return rest[0] ?? other
}
export function lastNumber(ns: readonly number[]): number {
  return lastOf(ns, ns.length)
}

/** TypeScript infers nothing from a `NoInfer` position: `T` is its default, and `unknown` without one, never the argument's type. */
export function defaulted<T = number>(x: NoInfer<T>): T {
  return x
}
export function defaultedThree(): number {
  return defaulted(3)
}
export function defaultedList<T = number>(xs: NoInfer<readonly T[]>): number {
  return xs.length
}
export function defaultedListOf(ns: readonly number[]): number {
  return defaultedList(ns)
}
export function alone<T>(x: NoInfer<T>): number {
  return 1
}
export function aloneThree(): number {
  return alone(3)
}

/** `NoInfer<Foo>` is a member the two unions share, so `T` is what is left, `number`. The union itself is not discriminated (TSL-E103). */
export function either<T>(x: NoInfer<Foo> | T): number {
  return 1
}
export function eitherNumber(n: number): number {
  return either(n)
}

/** A constrained base, bound to a record: the substitution is over the binding, not the constraint. */
export function withRest<T extends Foo>(first: T, other: NoInfer<T>): { readonly first: T; readonly other: NoInfer<T> } {
  return { first, other }
}
export function restOf(foo: { readonly a: number; readonly b: string }): string {
  return withRest(foo, foo).other.b
}

/** Refused: a literal at the parameter `NoInfer<T>` with `T` a record class, whose own `area` is an accessor of the class. */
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
export function take<T>(first: T, other: NoInfer<T>): T {
  return other
}
export function takeLiteral(r: Rect, n: number): number {
  return take(r, { w: n, h: 2, area: 7 }).w
}
export function takeFields(r: Rect): number {
  return take(r, r).w
}

/** Refused TSL-E108: an optional field whose `NoInfer` type admits `undefined` or `null` (the absent key would be confused with it). */
export type HeldUndef = { readonly k?: NoInfer<Foo | undefined> }
export type HeldNull = { readonly k?: NoInfer<Foo | null> }
export function mergeUndef(a: { readonly z: number }, b: HeldUndef): { readonly z: number; readonly k?: Foo | undefined } {
  return { ...a, ...b }
}
export function isAbsent(b: HeldNull): boolean {
  return b.k === undefined
}
