// FunctionType: modelled
export function fn(f: (n: number) => number): number { return f(1) }
// ConstructorType: refused TSL-E107
export function constructorType(c: new () => { readonly a: number }): number { return new c().a }
// ArrayType: modelled
export function arrayType(xs: readonly number[]): number { return xs.length }
// TupleType: modelled
export function tuple(t: readonly [number, string]): number { return t[0] }
// TupleType: refused TSL-E115
// OptionalType: refused TSL-E115
export function tupleOptional(t: readonly [number, string?]): number { return t[0] }
// TupleType: refused TSL-E115
// RestType: refused TSL-E115
export function tupleRest(t: readonly [number, ...string[]]): number { return t[0] }
type Shape = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: number }
// UnionType: modelled
export function union(s: Shape): number { return s._tag === "A" ? s.a : s.b }
// UnionType: modelled
export function unionBothNil(x: number | null | undefined): number { return x ?? 0 }
// UnionType: modelled
export function unionUntagged(x: string | { readonly a: number }): number { return typeof x === "string" ? 0 : x.a }
// UnionType: refused TSL-E303
export function unionLiteralObject(x: "a" | { readonly a: number }): number { return x === "a" ? 0 : x.a }
// UnionType: refused TSL-E123
export function voidOrNull(f: () => void | null): number { return f() === null ? 1 : 0 }
// UnionType: modelled
export function fieldBothNil(o: { readonly a?: number | null }): number { return o.a ?? 0 }
// IntersectionType: modelled
export function intersection(x: { readonly a: number } & { readonly b: number }): number { return x.a + x.b }
// IntersectionType: refused TSL-E108
export function intersectionPrimitive(x: number & { readonly brand: "a" }): number { return x + 1 }
type Elem<T> = T extends readonly (infer U)[] ? U : never
// ConditionalType: modelled
export function conditionalType(x: Elem<readonly number[]>): number { return x }
// ConditionalType: refused TSL-E122
export function conditionalOpen<T>(x: T, f: (y: Elem<T>) => number): number { return x === undefined ? 0 : f.length }
// InferType: modelled
export function inferType(x: Elem<readonly string[]>): string { return x }
// ParenthesizedType: modelled
export function parenthesizedType(x: (number)): number { return x }
// IndexedAccessType: modelled
export function indexed(x: { readonly a: number }["a"]): number { return x }
// MappedType: modelled
export function mapped(x: { readonly [K in "a" | "b"]: number }): number { return x.a + x.b }
// MappedType: modelled
export function mappedPartial(x: Partial<{ readonly a: number }>): number { return x.a ?? 0 }
// LiteralType: modelled
export function literal(x: 1 | 2): number { return x }
// UnknownKeyword: modelled
export function unknownInspected(x: unknown): string { return typeof x === "string" ? x : "" }
// UnknownKeyword: refused TSL-E101
export function unknownReturned(x: unknown): {} { return x ?? 1 }
// AnyKeyword: refused TSL-E100
export function anyType(x: any): number { return 1 }
// NeverKeyword: refused TSL-E116
export function neverType(x: never): number { return 1 }
// SymbolKeyword: refused TSL-E102
export function symbolType(x: symbol): number { return 1 }
// TemplateLiteralType: modelled
export function templateType(x: `a${string}`): string { return x }
// TypeReference: refused TSL-E110
export function stringMapped(x: Uppercase<string>): string { return x }
// ImportType: modelled
export function importType(x: import("./other.ts").Other): number { return x.a }
// IndexSignature: refused TSL-E104
export function numberIndex(x: { readonly [k: number]: string }): number { return 1 }
// TypeReference: refused TSL-E113
export function mapObjectKey(x: ReadonlyMap<{ readonly a: number }, number>): number { return x.size }
// TypeReference: refused TSL-E118
export function weakMap(x: WeakMap<object, number>): number { return 1 }
interface Fluent { readonly n: number; readonly next: () => this }
// ThisType: refused TSL-E109
export function thisType(x: Fluent): number { return x.next().n }
// TypeParameter: modelled
export function generic<T>(x: T): T { return x }
// TypeParameter: modelled
export function genericUse(n: number): number { return generic(n) }
type MapTree = ReadonlyMap<string, MapTree>
// TypeReference: refused TSL-E118
export function recursiveMap(x: MapTree): number { return x.size }
// ObjectKeyword: modelled
export function objectType(x: object): number { return 1 }
// TupleType: refused TSL-E500
export function tupleMap(t: readonly [number, number]): readonly number[] { return t.map((x) => x + 1) }
// TupleType: refused TSL-E512
export function tupleToArray(t: readonly [number, number]): readonly number[] { return t }
// TupleType: modelled
export function tupleToTuple(t: readonly [number, string]): readonly [number, string | undefined] { return t }
// UnionType: modelled
export function unionDate(x: string | Date): number { return typeof x === "string" ? 0 : x.getTime() }
// UnionType: modelled
export function unionTwoRecords(x: { readonly a: number } | { readonly b: number }): number { return "a" in x ? x.a : 0 }
// UnionType: refused TSL-E103
export function unionNilsOnly(x: null | undefined): number { return x === null ? 1 : 0 }
// IntersectionType: refused TSL-E108
export function brand(x: string & { readonly __brand: "Id" }): string { return x }
// UnionType: modelled
// IntersectionType: modelled
export function openString(x: "a" | (string & {})): string { return x }
// IntersectionType: refused TSL-E108
export function intersectionConflict(x: { readonly a: string } & { readonly a: number }): number { return 1 }
// UnknownKeyword: modelled
export function unknownCompared(x: unknown): boolean { return x === null }
// UnknownKeyword: modelled
export function unknownPassed(x: unknown): readonly unknown[] { return [x] }
// UnknownKeyword: modelled
export function unknownStored(x: unknown): { readonly v: unknown } { return { v: x } }
// SymbolKeyword: refused TSL-E102
export function symbolRecord(x: Readonly<Record<symbol, number>>): number { return 1 }
// ArrayType: modelled
export function readonlyArray(x: ReadonlyArray<number>): number { return x.length }
// TypePredicate: modelled
export function typePredicate(x: number | string): x is string { return typeof x === "string" }
// TypeQuery: modelled
export function typeQuery(x: typeof LIST): number { return x.length }
const LIST = ["a", "b"]
// TypeOperator: modelled
export function keyOf(x: keyof { readonly a: number; readonly b: number }): string { return x }

// IndexSignature: modelled
export function stringRecord(x: { readonly [k: string]: number }): number { return x["a"] ?? 0 }
// UnionType: modelled
export function unionNumbers(x: 1 | "a"): number { return x === 1 ? 1 : 0 }
// TypeReference: modelled
export function mapType(x: ReadonlyMap<string, number>): number { return x.size }
// TypeReference: modelled
export function setType(x: ReadonlySet<string>): number { return x.size }
// TypeReference: modelled
export function recordType(x: Readonly<Record<"a" | "b", number>>): number { return x.a }
// TypeParameter: refused TSL-E122
export function typeParameterOpen<T>(x: T, n: number): number { return n }
interface Chained { readonly n: number; readonly next?: this }
// ThisType: modelled
export function thisField(x: Chained): number { return x.n }
type Failure = { readonly _tag: "f" }
// UnionType: modelled
export function unionTagged(x: { readonly _tag: "a"; readonly n: number } | Failure): number { return x._tag === "a" ? x.n : 0 }
// UnionType: modelled
export function unionRecordBeside(x: string | { readonly a: number }): number { return typeof x === "string" ? 0 : x.a }
// UnknownKeyword: modelled
export function unknownRecord(x: Readonly<Record<string, unknown>>): number { return Object.entries(x).length }
// UnknownKeyword: refused TSL-E101
export function unknownSet(x: ReadonlySet<unknown>): number { return x.size }
declare const tagged: unique symbol
// IntersectionType: modelled
export function brandBySymbol(x: string & { readonly [tagged]: "Id" }): string { return x }
// IntersectionType: modelled
export function intersectionNarrower(x: { readonly a: string } & { readonly a: "b" }): string { return x.a }
type Boxed<T extends string> = { readonly [K in T]: number }
// ConditionalType: refused TSL-E105
export function conditionalInside<T extends string>(n: number, f: (x: T extends "a" ? number : string) => number): number { return n }
export function conditionalInsideUse(n: number): number { return conditionalInside<"a" | "b">(n, () => 1) }
// MappedType: refused TSL-E106
export function mappedOpen<T extends string>(x: Boxed<T>, k: T): number { return x[k] }
export function mappedOpenUse(): number { return mappedOpen<string>({}, "a") }
// TypeReference: modelled
export function pickOmit(x: Pick<Whole, "a">, y: Omit<Whole, "a">, z: Partial<Whole>): number { return x.a + y.b + (z.a ?? 0) }
interface Whole { readonly a: number; readonly b: number }
// TypeReference: modelled
export function mapNumberKey(x: ReadonlyMap<number, string>): number { return x.size }
// UnionType: modelled
export function unionToUnion(x: Whole | "a"): Whole | "a" | "b" { return x }
// TypeOperator: modelled
export function readonlyOperator(x: readonly number[]): number { return x.length }
