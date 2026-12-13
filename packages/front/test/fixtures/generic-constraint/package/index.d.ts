// The package declaration of the constrained-callee fixture (T-FLOW-22): each export takes a parameter whose declared type is a type parameter of its own.
// One export per call: an external's parameters are those of ONE call (C09.17b), so two calls of one export with different type arguments would make the recorded parameters depend on which call is refused.
export declare function iterArrays<T extends Iterable<{ readonly length: number }>>(x: T): void
export declare function iterLens<T extends Iterable<{ readonly length: number }>>(x: T): void
export declare function iterTupleArray<T extends Iterable<{ readonly length: number }>>(x: T): void
export declare function iterTupleLens<T extends Iterable<{ readonly length: number }>>(x: T): void
export declare function boundArray<T extends { readonly length: number }>(x: T): void
export declare function boundString<T extends { readonly length: number }>(x: T): void
export declare function boundLen<T extends { readonly length: number }>(x: T): void
export declare function chainedArrays<T extends U, U extends V, V extends Iterable<{ readonly length: number }>>(x: T): void
export declare function chainedLens<T extends U, U extends V, V extends Iterable<{ readonly length: number }>>(x: T): void
export declare function freeArrays<T>(x: T): void
export declare function secondArrays<A, B extends Iterable<{ readonly length: number }>>(a: A, b: B): void
export declare function secondFree<A, B extends Iterable<{ readonly length: number }>>(a: A, b: B): void
export declare function manyArrays<T extends Iterable<{ readonly length: number }>>(...xs: T[]): void
export declare function manyLens<T extends Iterable<{ readonly length: number }>>(...xs: T[]): void
// A declared constraint the checker cannot answer.
export declare function circularArray<T extends U, U extends T>(x: T): void
// An explicit type argument makes the instantiated parameter differ from the argument; a constraint that finds nothing (`{}`, `unknown`) must not lift the refusal the instantiated reading gives (reviewer probe).
export declare function explicitEmpty<T extends {}>(x: T): T
export declare function explicitUnknown<T extends unknown>(x: T): T
// T-FLOW-29: a parameter that mentions a constrained type parameter below its top is related through the constraint where it occurs.
export interface Box<T> { readonly value: T }
export declare function nestedArrays<T extends { readonly length: number }>(xs: ReadonlyArray<T>): void
export declare function nestedLens<T extends { readonly length: number }>(xs: ReadonlyArray<T>): void
export declare function nestedBoxArray<T extends { readonly length: number }>(box: Box<T>): void
export declare function nestedBoxLen<T extends { readonly length: number }>(box: Box<T>): void
export declare function nestedMakerArray<T extends { readonly length: number }>(make: () => T): void
export declare function nestedVisitorLens<T extends { readonly length: number }>(items: ReadonlyArray<T>, visit: (item: T) => void): void
export declare function eitherArray<T extends { readonly length: number }, U>(x: T | U, t: T, u: U): void
export declare function eitherLen<T extends { readonly length: number }, U>(x: T | U, t: T, u: U): void
export declare function nestedCircular<T extends U, U extends T>(xs: ReadonlyArray<T>): void
// A Map's values and an index signature's values (R1's Map comparison in the declared reading).
export declare function nestedMapArrays<T extends { readonly length: number }>(m: ReadonlyMap<string, T>): void
export declare function nestedMapLens<T extends { readonly length: number }>(m: ReadonlyMap<string, T>): void
export declare function nestedIndexArrays<T extends { readonly length: number }>(x: { readonly [k: string]: T }): void
export declare function nestedIndexLens<T extends { readonly length: number }>(x: { readonly [k: string]: T }): void
// T-FLOW-33: a callback the detached mapper does not map (its parameter is a `Readonly<Record<number, X>>`, a numeric index signature;
// the string spelling maps since T-P2-25) is related by its
// checker type, not skipped: what the callee passes against the callback's own parameter, through an index signature's values, a union's
// members, a tuple's slots and a reference's type arguments. (A declaration's own `Readonly<Record<number, …>>` parameter is refused TSL-E104 first.)
export declare function visitsArrayRecord(visit: (r: Readonly<Record<number, ReadonlyArray<number>>>) => number): void
export declare function visitsLenRecord(visit: (r: Readonly<Record<number, { readonly length: number }>>) => number): void
export declare function visitsArrayRecordOrNone(visit: (r: Readonly<Record<number, ReadonlyArray<number>>> | undefined) => number): void
export declare function visitsLenRecordOrNone(visit: (r: Readonly<Record<number, { readonly length: number }>> | undefined) => number): void
export declare function visitsArrayRecordPair(visit: (p: readonly [Readonly<Record<number, ReadonlyArray<number>>>, number]) => number): void
export declare function visitsLenRecordPair(visit: (p: readonly [Readonly<Record<number, { readonly length: number }>>, number]) => number): void
export declare function visitsArrayRecordList(visit: (rs: ReadonlyArray<Readonly<Record<number, ReadonlyArray<number>>>>) => number): void
export declare function visitsLenRecordList(visit: (rs: ReadonlyArray<Readonly<Record<number, { readonly length: number }>>>) => number): void
// T-FLOW-33 review F1: the callee passes a record of arrays to a callback whose own parameter has a property beside its string index:
// the record's values land at the property too (`x.a`), so they are related against it, not against the string index alone.
export declare function visitsArrayRecordAtProperty(visit: (r: Readonly<Record<number, ReadonlyArray<number>>>) => number): void
export declare function visitsLenRecordAtProperty(visit: (r: Readonly<Record<number, { readonly length: number }>>) => number): void
// T-FLOW-36 (C01.30): a parameter with a property beside its `unknown` string index. A mapped record argument's field is related against
// the property of its name (`x.a`, read as a `Len`), not against the index signature alone.
export declare function optLenIdxLiteral(x: { readonly a?: { readonly length: number }; readonly [k: string]: unknown }): void
export declare function optLenIdxRecord(x: { readonly a?: { readonly length: number }; readonly [k: string]: unknown }): void
export declare function optLenIdxLen(x: { readonly a?: { readonly length: number }; readonly [k: string]: unknown }): void
