// T-FLOW-22: the declared (uninstantiated) signature of a resolved call and the base constraint of a type parameter, one declaration per
// shape. The first call of a declaration is the one asked about.
export interface Len { readonly length: number }
export interface Box<T> { readonly value: T }
export type Xss = ReadonlyArray<ReadonlyArray<number>>

declare function constrained<T extends Iterable<Len>>(x: T): void
declare function unconstrained<T>(x: T): void
declare function intersected<T extends Iterable<Len> & { readonly extra?: number }>(x: T): void
declare function chained<T extends U, U extends V, V extends Iterable<Len>>(x: T): void
declare function recursive<T extends Box<T>>(x: T): void
// @ts-expect-error a circular constraint: the checker reports it and answers no constraint
declare function circular<T extends U, U extends T>(x: T): void
declare function plain(x: number): void
declare function nested<T extends Len>(xs: ReadonlyArray<T>): void
declare function second<A, B extends Iterable<Len>>(a: A, b: B): void
declare function restOfT<T extends Iterable<Len>>(...xs: T[]): void

export const viaConstrained = (xss: Xss): void => constrained(xss)
export const viaConstrainedExplicit = (xss: Xss): void => constrained<Xss>(xss)
export const viaUnconstrained = (xss: Xss): void => unconstrained(xss)
export const viaIntersected = (xss: Xss): void => intersected(xss)
export const viaChained = (xss: Xss): void => chained(xss)
export const viaRecursive = (box: Box<Box<never>>): void => recursive(box)
export const viaCircular = (xss: Xss): void => circular(xss)
export const viaPlain = (): void => plain(1)
export const viaNested = (ls: ReadonlyArray<Len>): void => nested(ls)
export const viaSecond = (xss: Xss): void => second(1, xss)
export const viaRest = (xss: Xss): void => restOfT(xss, xss)
export const viaMethod = (ls: ReadonlyArray<Len>): void => { ls.map((l) => l) }
export const viaFill = (l: Len): void => { [l].fill(l) }
