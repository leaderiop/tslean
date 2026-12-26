interface Base { readonly n: number }
interface Exact { readonly n?: number; readonly m: number }
interface Open { readonly n?: number | undefined; readonly m: number }
interface Merged { readonly n: number; readonly m: number }

/* A spread of a record with an exact optional key: an absent key leaves the earlier value, a present one overrides it. */
//@ exact a
//@ exact b
export function merged(a: Base, b: Exact): Merged { return { ...a, ...b } }
/* A reference: its option is the absent key. */
interface Link { readonly at?: Base; readonly m: number }
//@ exact a
//@ exact b
export function mergedRef(a: { readonly at: Base }, b: Link): { readonly at: Base; readonly m: number } { return { ...a, ...b } }

/* A key that admits `undefined`: read, passed through and updated alike on both sides. */
export function openRead(x: Open): number { return x.n ?? -1 }
export function openAbsent(x: Open): boolean { return x.n === undefined }
export function openSame(x: Open): Open { return x }
//@ exact x
export function openUpdate(x: Open): Open { return { ...x, m: 1 } }
export function openFromExact(x: Exact): Open { return x }

/* Two types in place that differ by the `undefined` alone are two records: a value of the first lands at the second in every position. */
type InE = { readonly n?: number }
type InO = { readonly n?: number | undefined }
export function flowKind(x: InO): string { return x.n === undefined ? "none" : "some" }
export function flowList(xs: readonly InE[]): readonly InO[] { return xs }
export function flowCallback(xs: readonly InE[]): readonly string[] { return xs.map(flowKind) }
export function flowPredicate(xs: readonly InE[]): boolean { return xs.some((x: InO) => x.n === undefined) }
export function flowFold(xs: readonly InE[]): number { return xs.reduce((sum: number, x: InO) => sum + (x.n === undefined ? 1 : 2), 0) }
export function flowNested(x: { readonly in?: InE; readonly k: string }): { readonly in?: InO; readonly k: string } { return x }
export function flowTuple(x: readonly [InE, string]): readonly [InO, string] { return x }
export function flowNil(x: InE | undefined): InO | undefined { return x }
export function flowRecord(x: Readonly<Record<string, InE>>): Readonly<Record<string, InO>> { return x }
type VarE = { readonly k: "a"; readonly n?: number } | { readonly k: "b"; readonly s: string }
type VarO = { readonly k: "a"; readonly n?: number | undefined } | { readonly k: "b"; readonly s: string }
export function flowUnion(x: VarE): VarO { return x }
export function flowFunction(x: InE): string { const f: (y: InE) => string = flowKind; return f(x) }
