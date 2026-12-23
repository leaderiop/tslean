// T-P6-85: overload sets that stay refused, `TSL-E230` at the first signature, with the claim the implementation does not
// state. TypeScript accepts every one of them.

/** Lies: the body returns its argument's text, the first overload says a number. */
export function lies(x: string): string
export function lies(x: number): number
export function lies(x: string | number): string | number {
  return `${x}`
}
export function believes(n: number): number {
  return lies(n) + 1
}

/** A result narrower in one literal only: `1 | 2` and `number` have one model type. */
export function narrow(x: number): 1 | 2
export function narrow(x: number, y: number): number
export function narrow(x: number, _y?: number): number {
  return x
}

export function wider(x: string): string | undefined
export function wider(x: number): string
export function wider(x: string | number): string {
  return `${x}`
}

/** `never`: the checker drops the code after the call, the body returns. */
export function stops(x: string): never
export function stops(x: number): void
export function stops(_x: string | number): void {}

/** The overload admits any argument (the checker calls `any` assignable to `string`). */
export function untyped(x: any): number
export function untyped(x: string, y: number): number
export function untyped(x: string, _y?: number): number {
  return x.length
}

/** A parameter the overload omits, of a type with no absent value in the model. */
export function omitted(x: number): number
export function omitted(x: number, y: unknown): number
export function omitted(x: number, y?: unknown): number {
  return typeof y === "string" ? y.length : x
}

/** Assignable only through the overload: `{ x, y: number }` to `{ x }` to `{ x, y?: string }`. */
export function through(p: { readonly x: number }): number
export function through(p: string): number
export function through(p: string | { readonly x: number; readonly y?: string }): number {
  return typeof p === "string" ? 0 : p.x
}

/** One call signature that is not the implementation's: the function as a value would have its type. */
export function single(x: string): number
export function single(x: string | number): number {
  return typeof x === "string" ? x.length : x
}
export function singleOptional(x: string): number
export function singleOptional(x: string, _y?: number): number {
  return x.length
}

export function guard(x: string | number): x is string
export function guard(x: string | number, y: number): x is string
export function guard(_x: string | number, _y?: number): _x is string {
  return true
}

/** The predicate is the overloads' claim only: the checker's result type of each is `boolean`, the implementation's. */
export function guardOverloads(x: string | number): x is string
export function guardOverloads(x: string | number, y: number): x is string
export function guardOverloads(x: string | number, _y?: number): boolean {
  return typeof x === "number"
}

/** One signature has the predicate. */
export function guardSecond(x: string | number): boolean
export function guardSecond(x: string | number, y: number): x is string
export function guardSecond(x: string | number, _y?: number): boolean {
  return typeof x === "number"
}
export function guardBody(x: string | number): boolean
export function guardBody(x: string | number, y: number): boolean
export function guardBody(x: string | number, _y?: number): x is string {
  return typeof x === "string"
}

export function generic<T>(x: T): T
export function generic<T>(x: T, y: number): T
export function generic<T>(x: T, _y?: number): T {
  return x
}

/** One signature is generic. */
export function genericFirst<T>(x: T): string
export function genericFirst(x: number, y: number): string
export function genericFirst(x: unknown, _y?: number): string {
  return typeof x
}
export function genericSecond(x: number, y: number): string
export function genericSecond<T>(x: T): string
export function genericSecond(x: unknown, _y?: number): string {
  return typeof x
}
export function genericBody(x: number): string
export function genericBody(x: string): string
export function genericBody<T>(x: T): string {
  return typeof x
}

/** A type literal written in each signature is a new type each time, whatever it says. */
export function literalArgument(p: { readonly a: number }): number
export function literalArgument(p: string): number
export function literalArgument(p: string | { readonly a: number }): number {
  return typeof p === "string" ? 0 : p.a
}
export function literalBeside(p: "id" | { readonly a: number }): number
export function literalBeside(p: string): number
export function literalBeside(p: string | { readonly a: number }): number {
  return typeof p === "string" ? 0 : p.a
}
export function literalResult(x: string): { readonly a: number }
export function literalResult(x: number): { readonly a: number }
export function literalResult(x: string | number): { readonly a: number } {
  return { a: typeof x === "string" ? 0 : x }
}
export function literalSingle(f: (n: number) => number): number
export function literalSingle(f: (n: number) => number): number {
  return f(1)
}

/** Different types that share a literal: naming it once would not make them agree. */
export function sharedResult(x: string): { readonly a: number }
export function sharedResult(x: number): string | { readonly a: number }
export function sharedResult(x: string | number): string | { readonly a: number } {
  return typeof x === "string" ? x : { a: x }
}
export function sharedSingle(p: { readonly a: number }): number
export function sharedSingle(p: string | { readonly a: number }): number {
  return typeof p === "string" ? 0 : p.a
}
export function sharedArgument(p: { readonly a: number } | { readonly b: number }): number
export function sharedArgument(p: string): number
export function sharedArgument(p: string | { readonly a: number } | { readonly b?: number; readonly c?: string }): number {
  return typeof p === "string" ? 0 : 1
}

export function restOverload(x: number, ...ys: number[]): number
export function restOverload(x: number, y: string): number
export function restOverload(x: number, _y?: number | string): number {
  return x
}
export function restBody(x: number): number
export function restBody(x: number, y: number): number
export function restBody(...xs: number[]): number {
  return xs.length
}

export function defaulted(x?: string): number
export function defaulted(x: string | undefined, y: number): number
export function defaulted(x: string | undefined = "abc", _y?: number): number {
  return x.length
}
export function pattern(p: readonly [number, number]): number
export function pattern(p: readonly [number, number], y: number): number
export function pattern([a, b]: readonly [number, number], _y?: number): number {
  return a + b
}
export function unannotated(x: number): number
export function unannotated(x: number, y: number): number
export function unannotated(x: number, _y?: number) {
  return x
}

export function extra(x: number): number
export function extra(x: number, y: number): number
export function extra(x: number): number {
  return x
}

/** Two overloads: as a value the function has an overload set for a type. */
export function valued(x: string): number
export function valued(x: number): number
export function valued(x: string | number): number {
  return typeof x === "string" ? x.length : x
}
export function asCallback(xs: readonly string[]): number[] {
  return xs.map(valued)
}
export function asAlias(x: number): number {
  const f = valued
  return f(x)
}
export function asTyped(x: number): number {
  const f: (x: number) => number = valued
  return f(x)
}
