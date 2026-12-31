// T-P6-216: a tuple that may itself be `undefined`, `null` or both, read through `?.`: a member at a literal index and the length.
// Either nil skips the read, whose value is then `undefined` (ECMA-262 §13.3.9); a present tuple gives its member and its arity.

export type N<T> = T | null | undefined
export type P = readonly [string, number]
export type U = readonly [string, unknown]
export type O = readonly [string | undefined, number]
export type K = readonly [string | number, boolean]
export type A = { readonly tag: "a"; readonly n: number }
export type B = { readonly tag: "b"; readonly s: string }
export type V = readonly [A | B, number]
export type T3 = readonly [number, string, boolean]
export interface H { readonly pair: P; readonly held: U; readonly maybe?: P }
export interface Outer { readonly inner: H }

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }
function pairs(t: N<P>, i: number): N<P> { if (i < 0) throw new Error("negative"); return t }

// A member: under each nil, first and last, of one, two and three members.
export function memberUndefined(t: P | undefined): number | undefined { return t?.[1] }
export function memberNull(t: P | null): number | undefined { return t?.[1] }
export function member(t: N<P>): number | undefined { return t?.[1] }
export function first(t: N<P>): string | undefined { return t?.[0] }
export function mutable(t: N<[string, number]>): number | undefined { return t?.[1] }
export function middle(t: N<T3>): string | undefined { return t?.[1] }
export function last(t: N<T3>): boolean | undefined { return t?.[2] }
export function only(t: N<readonly [number]>): number | undefined { return t?.[0] }
export function memberOr(t: N<P>): number { return t?.[1] ?? -1 }
export function memberIs(t: N<P>): boolean { return t?.[1] === 0 }
export function isAbsent(t: N<P>): boolean { return t?.[0] === undefined }
export function truthy(t: N<P>): string { return t?.[1] ? "yes" : "no" }
export function text(t: N<P>): string { return `${t?.[0]}` }
export function kindOf(t: N<P>): string { return typeof t?.[1] }

// Narrowed by a test of the read, read again with or without `?.`, and bound to a name.
export function narrowed(t: N<P>): string { return t?.[0] !== undefined ? t[0] : "absent" }
export function narrowedAgain(t: N<P>): string { return t?.[0] !== undefined ? t?.[0] : "absent" }
export function bound(t: N<P>): number { const x = t?.[1]; return x === undefined ? -1 : x }
export function assigned(t: N<P>): number { let x: number | undefined = undefined; x = t?.[1]; return x ?? -1 }

// A member that may itself be `undefined`: one `undefined`, whichever it is.
export function optional(t: N<O>): string | undefined { return t?.[0] }
export function optionalOr(t: N<O>): string { return t?.[0] ?? "absent" }
export function optionalNarrowed(t: N<O>): string { return t?.[0] !== undefined ? t[0] : "absent" }
export function optionalOnly(t: N<readonly [number | undefined]>): number | undefined { return t?.[0] }

// A member of several kinds, or of a tagged union, narrowed where the tuple may still be absent.
export function kinds(t: N<K>): string | number | undefined { return t?.[0] }
export function notText(t: N<K>): number { const x = typeof t?.[0] !== "string" ? t?.[0] : -1; return x ?? -2 }
export function isText(t: N<K>): string { return typeof t?.[0] === "string" ? t[0] : "no" }
export function variant(t: N<V>): number { const x = t?.[0]; return x === undefined ? -1 : x.tag === "a" ? x.n : -2 }
export function variantInPlace(t: N<V>): string { return t?.[0].tag === "b" ? t[0].s : "no" }
export function tagOf(t: N<V>): string | undefined { return t?.[0].tag }

export function notAInPlace(t: N<V>): string | undefined { return t?.[0].tag !== "a" ? t?.[0].s : "a" }
export function switched(t: N<P>): number { switch (t?.[0]) { case "x": return 1; case "y": return 2; default: return 0 } }

// A member declared `undefined`, and a read narrowed to `undefined`.
export function nilMember(t: N<readonly [undefined, number]>): undefined { return t?.[0] }
export function absentHere(t: N<P>): string | undefined { return t?.[0] === undefined ? t?.[0] : "there" }

// A member that is a function: a use of one says nothing of the type of the other.
type F = (n: number) => number
export function functions(there: boolean): number { const t: readonly [F, F] | undefined = there ? [(n) => n, (n) => n] : undefined; const f = t?.[0]; return f === undefined ? -1 : f(3) }

// A member that is `unknown`: the carrier, absent or not.
export function unknownUndefined(t: U | undefined): unknown { return t?.[1] }
export function unknownNull(t: U | null): unknown { return t?.[1] }
export function unknownMember(t: N<U>): unknown { return t?.[1] }
export function unknownShown(t: N<U>): string { return show(t?.[1]) }
export function unknownIsNull(t: N<U>): boolean { return t?.[1] === null }
export function unknownKind(t: N<U>): string { return typeof t?.[1] === "string" ? t?.[1] : show(t?.[1]) }
export function unknownNotNull(t: N<U>): string { return t?.[1] !== null ? show(t?.[1]) : "is null" }
export function unknownPresent(t: N<U>): string { return t?.[1] !== undefined ? show(t?.[1]) : "absent" }
export function unknownList(t: N<U>): number { return Array.isArray(t?.[1]) ? t?.[1].length : -1 }
export function unknownBound(t: N<U>): string { const x = t?.[1]; return x === null ? "is null" : x === undefined ? "is undefined" : show(x) }
export function besideUnknown(t: N<U>): string | undefined { return t?.[0] }
export function unknownOnly(t: N<readonly [unknown]>): unknown { return t?.[0] }

// The length: the arity, whatever the members are.
export function lengthUndefined(t: P | undefined): number | undefined { return t?.length }
export function lengthNull(t: P | null): number | undefined { return t?.length }
export function length(t: N<P>): number | undefined { return t?.length }
export function lengthOr(t: N<T3>): number { return t?.length ?? 0 }
export function lengthIs(t: N<P>): boolean { return t?.length === 2 }
export function lengthNarrows(t: N<P>): number { return t?.length === 2 ? t[1] : -1 }
export function arity(t: U): number { return t.length }
export function arityNested(t: readonly [unknown[], readonly [unknown, string], { readonly v: unknown }]): number { return t.length }
export function unknownLength(t: N<U>): number | undefined { return t?.length }

// In a longer chain, and of a receiver that is no name.
export function ofField(h: N<H>): number | undefined { return h?.pair[1] }
export function ofFieldLength(h: N<H>): number | undefined { return h?.pair.length }
export function ofInner(o: N<Outer>): number | undefined { return o?.inner.pair.length }
export function ofHeld(h: N<H>): unknown { return h?.held[1] }
export function ofMaybe(h: N<H>): string | undefined { return h?.maybe?.[0] }
export function maybeLength(h: H): number | undefined { return h.maybe?.length }
export function ofElement(ts: readonly P[]): number | undefined { return ts[0]?.[1] }
export function ofElementLength(ts: N<readonly P[]>): number | undefined { return ts?.[0]?.length }
export function nested(t: N<readonly [P, number]>): string | undefined { return t?.[0][0] }
export function nestedMaybe(t: N<readonly [P | undefined, number]>): string | undefined { return t?.[0]?.[0] }
export function nestedField(t: N<readonly [H, number]>): number | undefined { return t?.[0].pair[1] }
export function listMember(t: N<readonly [readonly string[], number]>): string | undefined { return t?.[0][1] }
export function ofMap(m: ReadonlyMap<string, P>, k: string): number | undefined { return m.get(k)?.[1] }
export function mapped(ts: readonly N<P>[]): (number | undefined)[] { return ts.map((t) => t?.[1]) }
export function stored(t: N<U>): readonly [string | undefined, number | undefined, unknown] { return [t?.[0], t?.length, t?.[1]] }
export function called(t: N<P>, i: number): number | undefined { return pairs(t, i)?.[1] }
export function calledLength(t: N<P>, i: number): number | undefined { return pairs(t, i)?.length }

// Computed by a constant.
export const OF_UNDEFINED = memberOr(undefined)
export const OF_NULL = memberOr(null)
export const OF_PAIR = memberOr(["a", 7])
export const OF_UNKNOWN = unknownKind(["a", "b"])
export const OF_NO_UNKNOWN = unknownKind(null)
export const OF_ARITY = arity(["a", 1])
export const OF_LENGTH = lengthOr(null)
export const OF_KINDS = notText([4, true])

// A member that may be `null` (T-P6-792): the stored `null` and the `undefined` of an absent tuple are two values.
export function memberThatMayBeNull(t: N<readonly [string | null, number]>): string | null | undefined { return t?.[0] }
export function memberOfBothNils(t: N<readonly [N<string>, number]>): string | null | undefined { return t?.[0] }
export function nullMemberNarrowed(t: N<readonly [string | null, number]>): string { return t?.[0] !== null ? t?.[0] ?? "absent" : "null" }
