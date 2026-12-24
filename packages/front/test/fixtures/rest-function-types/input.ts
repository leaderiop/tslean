// T-CHK-24: a function TYPE with a rest parameter is refused TSL-E230 where it is mapped (never one-list `fn`).
export type RestFn = (...xs: number[]) => number

export interface Holder {
  readonly f: (...xs: number[]) => number
}

export type Point = { readonly x: number }

// Refused: a parameter typed by a rest function type, never called.
export function takeRestTyped(f: (...xs: number[]) => number): number {
  return 0
}

export function callTake(): number {
  return takeRestTyped((a) => a)
}

export function takeAlias(f: RestFn): number {
  return 0
}

export function takeHolder(h: Holder): number {
  return 0
}

export function takeReadonlyRest(f: (...xs: readonly number[]) => number): number {
  return 0
}

export function takeLeadingRest(f: (a: number, ...xs: number[]) => number): number {
  return 0
}

export function takeArrayGeneric(f: (...xs: Array<number>) => number): number {
  return 0
}

export function takeGenericRest<T>(f: (...xs: T[]) => T): number {
  return 0
}

// Private and never called: nothing is known of `f`, so R-External refuses it (D-30).
function mapWith(xs: number[], f: (...a: number[]) => number): number[] {
  return xs.map(f)
}

export function returnsRest(): (...xs: number[]) => number {
  return (...xs: number[]) => xs.length
}

// The rest parameter's own type is refused first (an optional tuple member, TSL-E115): that diagnostic wins over the rest refusal.
export function takeOptionalTupleRest(f: (...r: [number, string?]) => number): number {
  return 0
}

// Siblings: a non-rest function type, an optional parameter, and a type used by a refused declaration.
export function takeArrayParam(f: (a: number[]) => number): number {
  return f([1, 2])
}

export function takeOptional(f: (a: number, b?: number) => number): number {
  return f(1)
}

export function takeFixed(f: (a: number, b: number) => number): number {
  return f(1, 2)
}

export function mixedUser(f: RestFn, p: Point): number {
  return p.x
}

export function pointSibling(p: Point): number {
  return p.x + 1
}
