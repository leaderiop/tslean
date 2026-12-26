/** T-P6-251: a type predicate claims that a record is another kind of value (a text, a list, a function), which TypeScript accepts where
 * that kind is assignable to the record. The value is still the record. Each function here only asks what kind of value it is, whether it
 * is there, or reads it as the record it is: the answer is the one Node gives for the record. */
interface Len { readonly length: number }
interface Sized { readonly size: number }
interface Empty {}
type Kinds = boolean | Len
const isText = (x: Len): x is string => x.length !== 5
const isMaybe = (x: Len | undefined): x is string | undefined => x === undefined || x.length !== 5
const isOrNull = (x: Len | null): x is string | null => x === null || x.length !== 5
const isList = (x: Len): x is readonly number[] => x.length !== 5
const isCallable = (x: Len): x is (n: number) => number => x.length !== 5
const isEither = (x: Len): x is string | readonly string[] => x.length !== 5
const isMixed = (x: Len): x is string | { readonly length: number; readonly z: number } => x.length !== 5
const isKindText = (x: Kinds): x is string => typeof x !== "boolean" || x
export function otherwise(x: Len): number { return isText(x) ? 1 : x.length }
export function kindOf(x: Len): string { return isText(x) ? typeof x : "no" }
export function kindTest(x: Len): boolean { return isText(x) ? typeof x === "string" : false }
export function kindOther(x: Len): boolean { return isText(x) ? typeof x !== "object" : false }
export function truth(x: Len): number { return isText(x) ? (x ? 1 : 2) : 0 }
export function truthIf(x: Len): number { if (isText(x)) { if (x) return 1; return 2 } return 0 }
export function negated(x: Len): boolean { return isText(x) ? !x : false }
export function andTest(x: Len, f: boolean): number { return isText(x) && x && f ? 1 : 0 }
export function whileTest(x: Len): number { let n = 0; if (isText(x)) while (x && n < 2) n++; return n }
export function pathKind(h: { readonly l: Len }): string { return isText(h.l) ? typeof h.l : "no" }
export function elementKind(xs: readonly Len[]): string { const x = xs[0]; return x !== undefined && isText(x) ? typeof x : "no" }
export function memberKind(p: readonly [Len, number]): string { return isText(p[0]) ? typeof p[0] : "no" }
export function nilTest(x: Len | undefined): boolean { return isMaybe(x) ? x === undefined : false }
export function nullTest(x: Len | null): boolean { return isOrNull(x) ? x === null : false }
export function nilTruth(x: Len | undefined): number { return isMaybe(x) ? (x ? 1 : 2) : 0 }
export function nilKind(x: Len | undefined): string { return isMaybe(x) ? typeof x : "no" }
export function nilKindTest(x: Len | undefined): boolean { return isMaybe(x) ? typeof x === "string" : false }
export function nullKindTest(x: Len | null): boolean { return isOrNull(x) ? typeof x === "object" : false }
export function listKind(x: Len): boolean { return isList(x) ? Array.isArray(x) : false }
export function listTruth(x: Len): number { return isList(x) ? (x ? 1 : 2) : 0 }
export function functionKind(x: Len): string { return isCallable(x) ? typeof x : "no" }
export function functionTest(x: Len): boolean { return isCallable(x) ? typeof x === "function" : false }
export function eitherList(x: Len): boolean { return isEither(x) ? Array.isArray(x) : false }
export function eitherKind(x: Len): string { return isEither(x) ? typeof x : "no" }
export function mixedLength(x: Len): number { return isMixed(x) ? (typeof x === "string" ? 100 : x.length) : 0 }
export function setKind(x: Sized): string { const q = (y: Sized): y is ReadonlySet<string> => true; return q(x) ? typeof x : "no" }
export function setTruth(x: Sized): boolean { const q = (y: Sized): y is ReadonlyMap<string, number> => true; return q(x) ? !x : true }
export function dateKind(x: Empty): string { const q = (y: Empty): y is Date => true; return q(x) ? typeof x : "no" }
export function numberTruth(x: Empty): number { const q = (y: Empty): y is number => true; return q(x) ? (x ? 1 : 2) : 0 }
export function kindsKind(x: Kinds): string { return isKindText(x) ? typeof x : "no" }
export function kindsTest(x: Kinds): boolean { return isKindText(x) ? typeof x === "string" : false }
export function kindsTruth(x: Kinds): number { return isKindText(x) ? (x ? 1 : 2) : 0 }
export function kindsNull(x: Kinds): boolean { return isKindText(x) ? x === null : false }
export function kindsUndefined(x: Kinds): boolean { return isKindText(x) ? x === undefined : false }
export function kindsList(x: Kinds): boolean { const q = (y: Kinds): y is readonly string[] => true; return q(x) ? Array.isArray(x) : true }
export function asTuple(x: readonly number[]): string { const q = (y: readonly number[]): y is readonly [number, number] => true; return q(x) ? typeof x : "no" }
export function sameText(s: string): number { const q = (y: string): y is "a" | "b" => true; return q(s) ? s.length : 0 }
const K: Len = { length: 3 }
export const constantKind: string = isText(K) ? typeof K : "no"
export const constantTest: boolean = isText(K) ? typeof K === "string" : true
export const constantTruth: boolean = isText(K) ? !K : true
export const constantList: boolean = isList(K) ? Array.isArray(K) : true
/** `{}` holds any value, so its kind is not known, and only a nil test has an answer (T-P6-251). */
export function anyNil(x: {} | undefined): boolean { const q = (y: {} | undefined): y is string | undefined => true; return q(x) ? x === undefined : true }
export function anyPresent(x: {}): boolean { const q = (y: {}): y is Date => true; return q(x) ? x === undefined : true }
