// T-CHK-17: signature shapes a source fixture cannot reach. Copied into a
// temporary `node_modules/tsl-shapes/` by the test (node_modules is ignored).
export declare function fixedThenRest(a: number, b: string, ...rest: boolean[]): void
export declare function tupleRest(...args: [number, string]): void
export declare function leadingThenTupleRest(first: boolean, ...args: [number, string]): void
export declare function optionalTupleRest(...args: [number, string?]): void
export declare const clock: { n: number; tick(this: { n: number }, k: number): void }
export declare function destructured({ a, b }: { a: number; b: string }): void
export declare function optionalParam(n?: number): void
export declare function defaultParam(n?: number, s?: string): void
export declare function tupleWithRest(...args: [number, ...string[]]): void
// T-CHK-18: the rest shapes T-CHK-17 left on the array fallback.
export declare function emptyRest(...a: []): void
export declare function unionRest(...a: [number] | [string, boolean]): void
export declare function variadicRest<T extends unknown[]>(...a: [...T, string]): void
export declare function genericRest<T extends unknown[]>(...a: T): void
// T-CHK-19: tuple rests that are not a bare tuple type to the adapter.
export interface Brand { readonly __brand: "b" }
export type Pair = [number, string]
export type BrandedPair = Pair & Brand
export declare function roTupleRest(...a: readonly [number, string]): void
export declare function tupleObjRest(...a: [number, string] & { tag: 1 }): void
export declare function tupleEmptyRest(...a: [number, string] & {}): void
export declare function brandedRest(...a: [number, string] & Brand): void
export declare function tuplesRest(...a: [number, ...string[]] & [number, string]): void
export declare function sameTuplesRest(...a: [number, string] & [number, string]): void
export declare function aliasRest(...a: Pair): void
export declare function aliasBrandedRest(...a: BrandedPair): void
export declare function roAliasRest(...a: Readonly<Pair>): void
export declare function arrayObjRest(...a: number[] & { tag: 1 }): void
export declare function roArrayRest(...a: readonly number[]): void
export declare function roArrayObjRest(...a: readonly number[] & { tag: 1 }): void
export declare function constrainedRest<T extends [number, string]>(...a: T): void
export declare function optionalObjRest(...a: [number, string?] & Brand): void
export declare function unionMixedRest(...a: [number, string] | number[]): void
export declare function unionSameElemRest(...a: [number] | [number, number]): void
export declare function unionBrandedRest(...a: ([number] & Brand) | [string, boolean]): void
export declare function tupleRoArrayRest(...a: [number, string] & readonly string[]): void
export declare function unionArraysRest(...a: number[] | string[]): void
export declare function unionArrayRoRest(...a: number[] | readonly number[]): void
export declare function emptyBrandedRest(...a: [] & Brand): void
export declare function pickRest<T>(...a: T[]): T
// T-CHK-19 (review): several calls of one id inside ONE function.
export declare function ident<T>(x: T): T
export declare function genArr<T extends unknown[]>(...a: T): void
export declare function refusedLater(a: number): void
export declare function refusedLater(...a: [number, ...string[]] & [number, string]): void
