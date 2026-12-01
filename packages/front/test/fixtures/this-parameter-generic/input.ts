// T-P0-73: a generic declaration with a `this` parameter (a type annotation only: JS never passes it, and the checker's
// signature omits it). Its inferred calls must be monomorphized like the explicit ones (they were refused TSL-E122).

export function genVoid<T>(this: void, x: T): T {
  return x
}

export function genUnknown<T>(this: unknown, x: T, y: number): T {
  return y > 0 ? x : x
}

export function genPair<A, B>(this: void, a: A, b: B): A {
  return b === b ? a : a
}

export function genDefault<T, U = boolean>(this: void, x: T, flag?: U): T {
  return flag === undefined ? x : x
}

export function callsInferred(n: number): number {
  return genVoid(n) + 1
}

export function callsExplicit(n: number): number {
  return genVoid<number>(n) * 2
}

export function callsInferredStr(s: string): string {
  return genVoid(s)
}

export function callsUnknown(n: number): number {
  return genUnknown(n, n)
}

export function callsPair(n: number, s: string): number {
  return genPair(n, s)
}

export function callsDefault(n: number): number {
  return genDefault(n)
}

export function noThisGen<T>(x: T): T {
  return x
}

export function callsNoThis(n: number): number {
  return noThisGen(n)
}

export function noThisDefault<T, U = boolean>(x: T, flag?: U): T {
  return flag === undefined ? x : x
}

export function callsNoThisDefault(n: number): number {
  return noThisDefault(n)
}

// TypeScript infers U from the argument here (U is `undefined`, then `number`), but the unifier binds no candidate for it: the
// call is refused rather than given U's default, with or without a `this` parameter.
export function gapOptional<T, U = boolean>(this: void, x: T, y?: U): T {
  return y === undefined ? x : x
}

export function callsGapOptional(n: number): number {
  return gapOptional(n, undefined)
}

export function gapUnion<U = boolean>(this: void, y: U | number): number {
  return y === y ? 1 : 0
}

export function callsGapUnion(): number {
  return gapUnion(5)
}

export function ctlOptional<T, U = boolean>(x: T, y?: U): T {
  return y === undefined ? x : x
}

export function callsCtlOptional(n: number): number {
  return ctlOptional(n, undefined)
}

export function ctlUnion<U = boolean>(y: U | number): number {
  return y === y ? 1 : 0
}

export function callsCtlUnion(): number {
  return ctlUnion(5)
}

// T occurs only in the `this` type: TypeScript infers it from the call's `this` value (`undefined`, so T = void), never from an
// argument. The default is not used in its place: refused (TSL-E122), as before T-P0-73.
export function thisTypedDefault<T = string>(this: T, x: number): number {
  return x
}

export function callsThisTypedDefault(n: number): number {
  return thisTypedDefault(n)
}

// A spread argument may reach any parameter, the `this` parameter's type included: refused as well.
export function thisTypedSpread<T = string>(this: T, x: number): number {
  return x
}

export function callsThisTypedSpread(p: [number]): number {
  return thisTypedSpread(...p)
}
