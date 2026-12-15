// T-P6-15: conditional types the checker resolves at a concrete use.
type IsText<T> = T extends string ? "text" : "other"
type Unwrap<T> = T extends readonly (infer E)[] ? E : T
type Drop<T> = T extends string ? never : T
type Flat<T> = T extends readonly (infer E)[] ? Flat<E> : T

/** The check type is concrete: the checker resolves the conditional to its true branch. */
export function concrete(x: IsText<string>): string {
  return x
}

/** A distributive conditional over a union: member by member, as the checker does. */
export function distributive(x: IsText<string | number>): string {
  return x === "text" ? "t" : "o"
}

/** `infer` in the extends clause: the checker binds `E`. */
export function inferred(x: Unwrap<readonly number[]>): number {
  return x + 1
}

/** A generic interface whose field is conditional on its parameter, at a concrete instantiation (T-P6-13). */
export interface Box<T> {
  readonly v: T extends string ? number : boolean
}
export function boxed(b: Box<string>): number {
  return b.v
}

/** A conditional that resolves to `never` maps to `never`, refused as before (TSL-E116). */
export function dropped(x: Drop<string>): number {
  return 0
}

/** A recursive conditional at a concrete use: the checker unrolls it, the mapper maps the result. */
export function flattened(x: Flat<readonly (readonly number[])[]>): number {
  return x
}
