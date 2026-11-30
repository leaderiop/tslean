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

// T-FLOW-29: the instantiation of a call's own type parameters (`typeArgumentsOf`) and whether a declared type mentions one
// (`mentionsTypeParameter`). The first call of a declaration is the one asked about.
declare function nestedPair<T extends Len, U>(pair: readonly [T, U]): void
declare function nestedOption<T extends Len>(x: T | undefined): void
declare function nestedMaker<T extends Len>(make: () => T): void
declare function nestedBox<T extends Len>(box: Box<T>): void
declare function nestedObject<T extends Len>(o: { readonly inner: T }): void
declare function nestedIndex<T extends Len>(x: { readonly [k: string]: T }): void
declare function either<T extends Len, U>(x: T | U, t: T, u: U): void
declare function hidden<T>(n: number): void
declare function optionalFree<T>(x: T | undefined): void
declare function partial<T>(x: Partial<T>): void
declare function looseFirst<T>(x: T | undefined, y: T): void
declare function exactFirst<T>(y: T, x: T | undefined): void

export const viaNestedPair = (pair: readonly [Len, string]): void => nestedPair(pair)
export const viaNestedOption = (l: Len | undefined): void => nestedOption(l)
export const viaNestedMaker = (l: Len): void => nestedMaker(() => l)
export const viaNestedBox = (b: Box<Len>): void => nestedBox(b)
export const viaNestedObject = (o: { readonly inner: Len }): void => nestedObject(o)
export const viaNestedIndex = (x: { readonly [k: string]: Len }): void => nestedIndex(x)
export const viaEither = (xs: ReadonlyArray<number>, l: Len): void => either(xs, xs, l)
export const viaHidden = (): void => hidden(1)
export const viaHiddenExplicit = (): void => hidden<Len>(1)
export const viaOptionalFree = (v: Len | string | undefined): void => optionalFree(v)
export const viaPartial = (l: Len): void => partial(l)
export const viaLooseFirst = (v: Len | undefined): void => looseFirst(v, v)
export const viaExactFirst = (v: Len | undefined): void => exactFirst(v, v)
