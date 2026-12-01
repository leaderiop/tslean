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
