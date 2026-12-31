// T-P6-207: an element (`x?.[i]`) and a property of a plain object (`x?.[k]`, `x?.k`) read from a value that may be `null` and
// `undefined`. Either nil skips the rest of the chain, the index or the key included, and the value is `undefined` (ECMA-262
// §13.3.9), never `null`.

export type N<T> = T | null | undefined
export type Kind = "a" | "b"
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type Bag = Record<string, number>
export interface R {
  readonly n: number
  readonly xs: readonly string[]
  readonly ys?: readonly string[]
  readonly both: readonly string[] | null | undefined
}

function pos(i: number): number { if (i < 0) throw new Error("negative"); return i }
function key(k: string): string { if (k === "") throw new Error("empty"); return k }
function lists(x: N<readonly string[]>, i: number): N<readonly string[]> { if (i < 0) throw new Error("negative"); return x }
function bags(x: N<Bag>, k: string): N<Bag> { if (k === "") throw new Error("empty"); return x }

// The value returned: an array, a string, elements that may be `undefined`, and elements of other types.
export function list(x: N<readonly string[]>): string | undefined { return x?.[0] }
export function text(x: N<string>): string | undefined { return x?.[0] }
export function options(x: N<readonly (string | undefined)[]>): string | undefined { return x?.[0] }
export function undefineds(x: N<readonly undefined[]>): undefined { return x?.[0] }
export function records(x: N<readonly R[]>): number | undefined { return x?.[0]?.n }
export function kinds(x: N<readonly Kind[]>): Kind | undefined { return x?.[0] }
export function mixed(x: N<readonly (string | number)[]>): string | number | undefined { return x?.[0] }
export function widened(x: N<readonly string[]>): string | null | undefined { return x?.[0] }

// The index: computed, and one that can throw, evaluated only when the receiver is present.
export function at(x: N<readonly string[]>, i: number): string | undefined { return x?.[i] }
export function textAt(x: N<string>, i: number): string | undefined { return x?.[i + 1] }
export function thrown(x: N<readonly string[]>, i: number): string | undefined { return x?.[pos(i)] }
export function indexOfIndex(x: N<readonly string[]>, is: N<readonly number[]>): string | undefined { return x?.[is?.[0] ?? 1] }

// Under `??` and `||`, tested, and compared.
export function orElse(x: N<readonly string[]>): string { return x?.[0] ?? "z" }
export function textOrElse(x: N<string>): string { return x?.[0] ?? "z" }
export function truthyOr(x: N<readonly string[]>): string { return x?.[0] || "z" }
export function isUndefined(x: N<readonly string[]>): boolean { return x?.[0] === undefined }
export function isNull(x: N<readonly string[]>): boolean { return x?.[0] === null }
export function textIsUndefined(x: N<string>): boolean { return x?.[0] === undefined }
export function is(x: N<readonly string[]>): boolean { return x?.[0] === "a" }
export function same(x: N<readonly string[]>, y: N<readonly string[]>): boolean { return x?.[0] === y?.[0] }
export function tested(x: N<readonly string[]>): number { if (x?.[0]) { return 1 } return 0 }
export function negated(x: N<readonly string[]>): boolean { return !x?.[0] }

// Bound to a local, and narrowed by a test of the read.
export function bound(x: N<readonly string[]>): string { const y = x?.[0]; if (y === undefined) return "none"; return y }
export function boundKind(x: N<readonly (string | number)[]>): string | undefined { const y = x?.[0]; return typeof y === "string" ? y : undefined }
export function boundVariant(x: N<readonly U[]>): number { const u = x?.[0]; return u !== undefined && u._tag === "A" ? u.a : 0 }
export function narrowed(x: N<readonly string[]>): string { return x?.[0] !== undefined ? x[0] : "none" }
export function narrowedKind(x: N<readonly (string | number)[]>): number { return typeof x?.[0] === "number" ? x[0] : 0 }
export function asserted(x: N<readonly string[]>): string { return x?.[0]! }

// A link after the element, and an element after a link.
export function nested(x: N<readonly (readonly string[])[]>): string | undefined { return x?.[0]?.[1] }
export function deep(x: N<readonly (readonly string[])[]>): string | undefined { return x?.[0]?.[0]?.[0] }
export function lengthOf(x: N<readonly (readonly string[])[]>): number | undefined { return x?.[0]?.length }
export function tagOf(x: N<readonly U[]>): boolean { return x?.[0]?._tag === "A" }
export function call(x: N<readonly (readonly number[])[]>): boolean | undefined { return x?.[0]?.includes(1) }
export function walked(x: N<readonly (readonly string[])[]>): number { let n = 0; for (const s of x?.[0] ?? []) { n = n + s.length } return n }
export function ofField(x: N<R>): string | undefined { return x?.xs[0] }
export function ofOptionalField(x: N<R>): string | undefined { return x?.ys?.[0] }

// The receiver: a field, a conditional, an element of a callback, a call that can throw, and one with one nil narrowed away.
export function field(x: R): string | undefined { return x.both?.[0] }
export function conditional(x: N<readonly string[]>, c: boolean): string | undefined { return (c ? x : null)?.[0] }
export function each(xs: readonly N<readonly string[]>[]): (string | undefined)[] { return xs.map((x) => x?.[0]) }
export function ofLists(x: N<readonly string[]>, i: number): string | undefined { return lists(x, i)?.[0] }
export function ofBags(x: N<Bag>, k: string): number | undefined { return bags(x, k)?.[k] }
export function noUndefined(x: N<readonly string[]>): string | undefined { return x === undefined ? "u" : x?.[0] }
export function noNull(x: N<readonly string[]>): string | undefined { return x === null ? "n" : x?.[0] }

// A string-keyed plain object: a computed key, a literal one and a name; values that may be `undefined`; a key that can throw.
export function bag(x: N<Bag>, k: string): number | undefined { return x?.[k] }
export function bagLiteral(x: N<Bag>): number | undefined { return x?.["q"] }
export function bagName(x: N<Bag>): number | undefined { return x?.q }
export function bagOr(x: N<Bag>, k: string): number { return x?.[k] ?? 0 }
export function bagIsUndefined(x: N<Bag>, k: string): boolean { return x?.[k] === undefined }
export function bagBound(x: N<Bag>, k: string): number { const y = x?.[k]; return y === undefined ? -1 : y }
export function bagOptions(x: N<Record<string, number | undefined>>, k: string): number | undefined { return x?.[k] }
export function bagThrown(x: N<Bag>, k: string): number | undefined { return x?.[key(k)] }
export function bagOfLists(x: N<Record<string, readonly string[]>>, k: string): string | undefined { return x?.[k]?.[0] }
export function listOfBags(x: N<readonly Bag[]>, k: string): number | undefined { return x?.[0]?.[k] }

// A receiver with one nil, or none, is as it was.
export function onlyNull(x: readonly string[] | null): string | undefined { return x?.[0] }
export function onlyUndefined(x: Bag | undefined, k: string): number | undefined { return x?.[k] }
export function noNil(x: string): string | undefined { return x[0] }

// Read by a constant: the checker narrows the receiver to its initialiser, and the element is the value of the computation.
export const BOTH: readonly string[] | null | undefined = ["a", "b"]
export const OF_BOTH = BOTH?.[1]
export const TEXT: string | null | undefined = "xy"
export const OF_TEXT = TEXT?.[1]
export const ONE: readonly string[] | undefined = ["a", "b"]
export const OF_ONE = ONE?.[5]
export const OF_CALL = list(BOTH)
export const OF_NULL = list(null)
export const OF_BAG = bag(undefined, "k")

// An element or a value that may be `null` (T-P6-792): the stored `null` and the `undefined` of what is not there are two values.
export function nullElements(x: N<readonly (string | null)[]>): string | null | undefined { return x?.[0] }
export function nilElements(x: N<readonly N<string>[]>): string | null | undefined { return x?.[0] }
export function nullValues(x: N<Record<string, string | null>>, k: string): string | null | undefined { return x?.[k] }
