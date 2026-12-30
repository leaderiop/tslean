interface Len { readonly length: number }
type F = (n: number) => number
type Many = (...ns: readonly number[]) => number
const isF = (x: Len): x is F => x.length === 1
const isMany = (x: Len): x is Many => x.length === 1
const isNone = (x: Len): x is () => number => x.length === 1
const isAny = (x: unknown): x is F => false
function assertF(x: Len): asserts x is F {}
const LEN: Len = { length: 3 }
const TEXT: string = "a"

// A value that is no function, where a type predicate claims one: the call is refused, and the rest of the file is not (T-P6-336).
export function callsParameter(x: Len): number { return isF(x) ? x(1) : 0 }
export function callsConstant(): number { return isF(LEN) ? LEN(1) : 0 }
export function callsOption(x: Len | undefined): number { return x !== undefined && isF(x) ? x(1) : 0 }
export function callsUnionOfKinds(x: boolean | Len): number { return typeof x !== "boolean" && isF(x) ? x(1) : 0 }
export function callsWithList(x: Len, ns: readonly number[]): number { return isMany(x) ? x(...ns) : 0 }
export function callsAsserted(x: Len): number { assertF(x); return x(1) }
export function callsElement(xs: readonly Len[]): number { let s = 0; for (const x of xs) if (isF(x)) s = s + x(2); return s }
export function callsInClosure(x: Len): F { return (n) => (isF(x) ? x(n) : 0) }
export function callsWithoutArgument(x: Len): number { return isNone(x) ? x() : 0 }
export function callsText(x: string): number { return isAny(x) ? x(1) : 0 }
export function callsNumber(x: number): number { return isAny(x) ? x(1) : 0 }
export function callsBoolean(x: boolean): number { return isAny(x) ? x(1) : 0 }
export function callsOptionalText(x: string | undefined): number { return isAny(x) ? x(1) : 0 }
export function callsUnknown(x: unknown): number { return isAny(x) ? x(1) : 0 }
export function callsList(x: readonly number[]): number { return isAny(x) ? x(1) : 0 }
export function callsTextConstant(): number { return isAny(TEXT) ? TEXT(1) : 0 }
export const CALLED: number = isF(LEN) ? LEN(1) : 0

// A field that the variants of a union have at different types is written at the variant that the local holds (T-P6-336).
type Two = { readonly k: "a"; f: number } | { readonly k: "b"; f: string }
type Maybe = { readonly k: "a"; f: number } | { readonly k: "b"; f: number | undefined }
type Absent = { readonly k: "a"; f?: number } | { readonly k: "b"; f: number }
type Nested = { readonly k: "a"; f: { readonly p: number } } | { readonly k: "b"; f: { readonly p: string } }
type Lists = { readonly k: "a"; f: readonly number[] } | { readonly k: "b"; f: readonly string[] }
export function writesNumber(n: number): number { let u: Two = { k: "a", f: 1 }; u.f = n; return u.f }
export function writesText(n: number): number { let u: Two = { k: "b", f: "x" }; u.f = "four"; return u.f.length + n }
export function writesSum(n: number): number { let u: Two = { k: "a", f: 1 }; u.f += n; return u.f }
export function writesBeside(n: number): number { let u: Maybe = { k: "a", f: 1 }; u.f = n; return u.f }
export function writesNothing(n: number): number { let u: Maybe = { k: "b", f: 1 }; u.f = undefined; return u.f === undefined ? n : -1 }
export function writesAbsent(n: number): number { let u: Absent = { k: "a" }; u.f = n; return u.f }
export function writesRecord(n: number): number { let u: Nested = { k: "a", f: { p: 1 } }; u.f = { p: n }; return u.f.p }
export function writesList(n: number): number { let u: Lists = { k: "a", f: [] }; u.f = [n, 1]; return u.f.length + n }
export function writesInClosure(n: number): number { return [1, 2].map((x) => { let u: Two = { k: "a", f: 1 }; u.f = x + n; return u.f }).length }
