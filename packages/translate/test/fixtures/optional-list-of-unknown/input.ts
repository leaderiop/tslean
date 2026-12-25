// T-P6-210: a list, or a record, that holds `unknown` values and may itself be `undefined`, `null` or both, read through `?.`.
// Either nil skips the read, whose value is then `undefined` (ECMA-262 §13.3.9), one of the values an `unknown` may be.

export type N<T> = T | null | undefined
export interface R { readonly n: number; readonly v: unknown; readonly xs: readonly unknown[]; readonly ys?: readonly unknown[] }
export interface Small { readonly v: unknown }
export interface Outer { readonly inner: R; readonly maybe?: R }

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }
function pos(i: number): number { if (i < 0) throw new Error("negative"); return i }
function lists(xs: N<unknown[]>, i: number): N<unknown[]> { if (i < 0) throw new Error("negative"); return xs }
function records(e: N<R>, i: number): N<R> { if (i < 0) throw new Error("negative"); return e }

// An element: under each nil, handed on, returned, and tested.
export function elementUndefined(xs: unknown[] | undefined): string { return show(xs?.[0]) }
export function elementNull(xs: readonly unknown[] | null): string { return show(xs?.[0]) }
export function element(xs: N<unknown[]>): string { return show(xs?.[0]) }
export function returned(xs: N<unknown[]>): unknown { return xs?.[0] }
export function isUndefined(xs: N<unknown[]>): boolean { return xs?.[0] === undefined }
export function isNull(xs: N<unknown[]>): boolean { return xs?.[0] === null }
export function kind(xs: N<unknown[]>): boolean { return typeof xs?.[0] === "string" }
export function isList(xs: N<unknown[]>): boolean { return Array.isArray(xs?.[0]) }

// The index: computed, and one that can throw, evaluated only when the list is present.
export function at(xs: N<unknown[]>, i: number): unknown { return xs?.[i] }
export function thrown(xs: N<unknown[]>, i: number): unknown { return xs?.[pos(i)] }
export function ofLists(xs: N<unknown[]>, i: number): unknown { return lists(xs, i)?.[0] }

// Narrowed by a test of the read, read again with or without `?.`, and bound to a name.
export function narrowed(xs: N<unknown[]>): string { return typeof xs?.[0] === "string" ? xs[0] : "no" }
export function narrowedAgain(xs: N<unknown[]>): string { return xs?.[0] !== undefined ? show(xs?.[0]) : "absent" }
// `!== null` leaves the receiver as it was: it may still be `undefined`.
export function notNull(xs: N<unknown[]>): string { return xs?.[0] !== null ? show(xs?.[0]) : "is null" }
export function narrowedList(xs: N<unknown[]>): number { return Array.isArray(xs?.[0]) ? xs?.[0].length : -1 }
export function bound(xs: N<unknown[]>): string { const y = xs?.[0]; return y === null ? "is null" : y === undefined ? "is undefined" : show(y) }

// The length.
export function lengthUndefined(xs: unknown[] | undefined): number | undefined { return xs?.length }
export function lengthNull(xs: readonly unknown[] | null): number | undefined { return xs?.length }
export function length(xs: N<unknown[]>): number | undefined { return xs?.length }
export function lengthOr(xs: N<unknown[]>): number { return xs?.length ?? -1 }
export function count(xs: N<unknown[]>): number { let n = 0; for (let i = 0; i < (xs?.length ?? 0); i++) { if (typeof xs?.[i] === "string") n = n + 1 } return n }

// Lists of lists, and of lists that may be absent.
export function nested(xs: N<unknown[][]>, i: number): unknown { return xs?.[0]?.[i] }
export function nestedLength(xs: N<unknown[][]>): number | undefined { return xs?.[0]?.length }
export function ofOptions(xs: N<(unknown[] | undefined)[]>): unknown { return xs?.[0]?.[0] }
export function inPlain(xs: unknown[][]): unknown { return xs[0]?.[0] }

// A record: a field that is `unknown`, one that is not, and one that is a list, by name and by a literal key.
export function fieldUndefined(e: R | undefined): unknown { return e?.v }
export function fieldNull(e: R | null): unknown { return e?.v }
export function field(e: N<R>): unknown { return e?.v }
export function fieldKey(e: N<R>): unknown { return e?.["v"] }
export function fieldShown(e: N<R>): string { return show(e?.v) }
export function smallShown(e: N<Small>): string { return typeof e?.v === "string" ? e?.v : show(e?.v) }
export function plainField(e: N<R>): number | undefined { return e?.n }
export function listField(e: N<R>): unknown { return e?.xs[0] }
export function listFieldLength(e: N<R>): number | undefined { return e?.xs.length }
export function optionalListField(e: N<R>): unknown { return e?.ys?.[0] }
export function optionalInPlain(e: R): unknown { return e.ys?.[0] }
export function innerField(o: N<Outer>): unknown { return o?.inner.v }
export function maybeField(o: N<Outer>): unknown { return o?.maybe?.v }
export function elementField(es: N<R[]>): unknown { return es?.[0]?.v }
export function elementPlainField(es: N<R[]>): number | undefined { return es?.[0]?.n }
export function ofRecords(e: N<R>, i: number): unknown { return records(e, i)?.v }

// The `unknown` field narrowed, read again with or without `?.`, and bound to a name.
export function fieldIs(e: N<R>): boolean { return e?.v === undefined }
export function fieldKind(e: N<R>): string { return typeof e?.v === "string" ? e.v : "no" }
export function fieldKindAgain(e: N<R>): string { return typeof e?.v === "string" ? e?.v : "no" }
export function fieldAgain(e: N<R>): string { return e?.v !== undefined ? show(e?.v) : "absent" }
export function fieldNotNull(e: N<R>): string { return e?.v !== null ? show(e?.v) : "is null" }
export function fieldList(e: N<R>): number { return Array.isArray(e?.v) ? e?.v.length : -1 }
export function fieldMapped(e: N<R>): string[] { return Array.isArray(e?.v) ? e?.v.map((x) => show(x)) : [] }
export function fieldAbsent(e: N<R>): unknown { return e?.v === undefined ? e?.v : "present" }
export function fieldUndefinedOnly(e: N<R>): undefined { return e?.v === undefined ? e?.v : undefined }
export function fieldBound(e: N<R>): string { const y = e?.v; return y === null ? "is null" : y === undefined ? "is undefined" : show(y) }

// Computed by a constant.
export const OF_UNDEFINED = element(undefined)
export const OF_NULL = element(null)
export const OF_LIST = element(["a"])
export const OF_LENGTH = lengthOr(null)
export const OF_NO_RECORD = smallShown(null)
export const OF_RECORD = smallShown({ v: "a" })
