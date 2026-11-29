// The package declaration of the rest-shape fixture (T-CHK-13): the shapes `externalParameters` reads a rest parameter by.
export declare function emptyRest(...a: []): void
export declare function unionRest(...a: [number] | [string, boolean]): void
export declare function tupleRest(...args: [number, string]): void
export declare function leadingThenTupleRest(first: boolean, ...args: [number, string?]): void
export declare function arrayRest(first: boolean, ...rest: number[]): void
export declare function emptyBrandedRest(...a: [] & { readonly brand: 1 }): void
// Callback shapes for the call-flow relation (the result of a function argument related to the callback's declared result).
export declare function withLength(cb: () => { readonly length: number }): void
export declare function withPair(cb: (x: { readonly n: number }) => void): void
export declare function takesLength(x: { readonly length: number }): void
export declare function overloaded(x: { readonly length: number }): void
export declare function overloaded(x: string, y: number): void
// A callable parameter the mapper rejects whole (an `any` member), whose call signature declares a record result: the relation walks the signature.
export declare function withCallable(cb: { (): { readonly length: number }; readonly tag?: any }): void
export declare function withCallablePass(cb: { (n: { readonly length: number }): void; readonly tag?: any }): void
// An overloaded callable parameter (two call signatures): the mapper has no form for it, so the relation walks each signature and its result.
export declare function withOverloads(cb: { (): { readonly length: number }; (n: number): { readonly length: number } }): void
// A callback with an `any` parameter: the mapper has no type for it, so the relation walks its signature (the `String#replace` shape) and the callback's declared result.
export declare function withAny(cb: (x: any) => { readonly length: number }): void
// An ambient constant WITH a literal initializer (valid in a declaration file): a host constant, not the program's.
export declare const KEYLIT = "n"
export declare const NUMLIT = 5
// The same without `declare` (a declaration file is ambient as a whole, so `export const` needs no modifier): no `declare` keyword to fall back on.
export const KEYLIT2 = "n"
export const NUMLIT2 = 6
// T-CHK-40: object parameters the mapper rejects whole (an `any` member, or a member of a type it refuses), so the relation decides by R8
// (`holdsNoRecord`): each holds a declared record at one place the walk reads (a property, a union part, an index signature value, a call
// signature result). A read lost without a panic there would answer "holds no record" and relate the record argument vacuously.
export declare function takesHolder(h: { readonly inner: { readonly length: number }; readonly tag?: any }): void
export declare function takesUnionHolder(h: { readonly u: { readonly length: number } | symbol }): void
export declare function takesIndexHolder(h: { readonly inner: { readonly [k: string]: { readonly length: number }; readonly tag?: any } }): void
export declare function takesCallHolder(h: { readonly inner: { (): { readonly length: number }; readonly tag?: any } }): void
// T-CHK-40, counter-fixtures to the expr.ts:849 proof (`extCallReceiverNode`): a call whose object is an ambient namespace member, or a
// class, of the package (a qualifier, not a value: a lost symbol read lowers it as a receiver value).
export declare namespace NS {
  function twice(n: number): number
  namespace Inner {
    function thrice(n: number): number
  }
}
export declare class Maker {
  static make(n: number): number
}
// T-CHK-40: a union parameter the mapper refuses (one member has an `any` property), given an argument whose own type is a union: the
// relation splits the argument into its constituents (`argumentConstituents`) before relating each to the parameter's members (R2).
export declare function takesLenOrTag(x: { readonly length: number } | { readonly tag?: any } | undefined): void
