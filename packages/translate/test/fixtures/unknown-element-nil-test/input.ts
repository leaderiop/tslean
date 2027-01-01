// T-P6-175: an element of `unknown[]`, a tuple member of type `unknown` and a property of an `unknown` object, tested for a nil or by
// `typeof` where an earlier test of the same read left `{}`, `{} | null` or `{} | undefined`. Each constant calls one of the functions;
// the test compares Node's value of it with the emitted Lean.

type Any = unknown

// Both nils, in both orders, then `typeof`.
function member(t: [unknown, string]): string { return t[0] !== null && t[0] !== undefined ? "some" : "nil" }
export const MEMBER = member(["a", "b"])
export const MEMBER_NUL = member([null, "b"])
export const MEMBER_UND = member([undefined, "b"])
function memberSwapped(t: [string, unknown]): string { return t[1] !== undefined && t[1] !== null ? "some" : "nil" }
export const MEMBER_SWAPPED = memberSwapped(["b", 1])
export const MEMBER_SWAPPED_NUL = memberSwapped(["b", null])
export const MEMBER_SWAPPED_UND = memberSwapped(["b", undefined])
function element(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? "some" : "nil" }
export const ELEMENT = element([false])
export const ELEMENT_NUL = element([null, 1])
export const ELEMENT_UND = element([undefined, 1])
export const ELEMENT_ABSENT = element([])
function elementSwapped(xs: readonly unknown[]): string { return xs[0] !== undefined && xs[0] !== null ? "some" : "nil" }
export const ELEMENT_SWAPPED = elementSwapped([0])
export const ELEMENT_SWAPPED_NUL = elementSwapped([null, 1])
export const ELEMENT_SWAPPED_ABSENT = elementSwapped([])
function tagged(t: [unknown, string]): string { return t[0] !== undefined && typeof t[0] === "number" ? "num" : "no" }
export const TAGGED = tagged([1, "a"])
export const TAGGED_STR = tagged(["1", "a"])
export const TAGGED_NUL = tagged([null, "a"])
export const TAGGED_UND = tagged([undefined, "a"])
function taggedLast(t: [unknown, string]): string { return t[0] !== null && t[0] !== undefined && typeof t[0] === "string" ? t[0] + t[1] : "no" }
export const TAGGED_LAST = taggedLast(["x", "y"])
export const TAGGED_LAST_NUM = taggedLast([1, "y"])
export const TAGGED_LAST_NUL = taggedLast([null, "y"])
export const TAGGED_LAST_UND = taggedLast([undefined, "y"])
function elementTagged(xs: unknown[]): number { return xs[0] !== undefined && xs[0] !== null && typeof xs[0] === "number" ? xs[0] + 1 : -1 }
export const ELEMENT_TAGGED = elementTagged([4])
export const ELEMENT_TAGGED_STR = elementTagged(["4"])
export const ELEMENT_TAGGED_NUL = elementTagged([null, 4])
export const ELEMENT_TAGGED_ABSENT = elementTagged([])

// The nil written on the left, and the tests that hold on the nil.
function either(xs: unknown[]): string { return null === xs[0] || undefined === xs[0] ? "nil" : typeof xs[0] }
export const EITHER_STR = either(["a"])
export const EITHER_NUM = either([1])
export const EITHER_BOOL = either([true])
export const EITHER_ARR = either([["a"], ["b"]])
export const EITHER_NUL = either([null, "a"])
export const EITHER_ABSENT = either([])
function onlyNull(t: [unknown, string]): string { return t[0] !== undefined && t[0] === null ? "null" : "other" }
export const ONLY_NULL = onlyNull([null, "a"])
export const ONLY_NULL_UND = onlyNull([undefined, "a"])
export const ONLY_NULL_STR = onlyNull(["null", "a"])
function onlyUndefined(xs: unknown[]): string { return xs[0] !== null && xs[0] === undefined ? "undefined" : "other" }
export const ONLY_UNDEFINED = onlyUndefined([undefined, 1])
export const ONLY_UNDEFINED_NUL = onlyUndefined([null, 1])
export const ONLY_UNDEFINED_ABSENT = onlyUndefined([])
export const ONLY_UNDEFINED_NUM = onlyUndefined([0])
function object(xs: unknown[]): string { return typeof xs[0] === "object" && xs[0] !== null ? "object" : "no" }
export const OBJECT = object([["a"], ["b"]])
export const OBJECT_NUL = object([null, 1])
export const OBJECT_STR = object(["a"])
function switched(xs: unknown[]): string { switch (typeof xs[0]) { case "object": return xs[0] === null ? "null" : "object"; case "undefined": return "undefined"; default: return "other" } }
export const SWITCHED_NUL = switched([null, 1])
export const SWITCHED_ARR = switched([["a"], ["b"]])
export const SWITCHED_ABSENT = switched([])
export const SWITCHED_NUM = switched([1])

// In statements, at an index that binds, in a lambda, through aliases and in a nested tuple.
function at(xs: readonly unknown[], i: number): string { if (xs[i + 1] === undefined) { return "undefined" } if (xs[i + 1] === null) { return "null" } return typeof xs[i + 1] === "boolean" ? "bool" : "other" }
export const AT = at([false, true], 0)
export const AT_NUL = at([1, null], 0)
export const AT_OUT = at([false, true], 1)
export const AT_STR = at(["b", "a"], 0)
function counted(ts: [Any, string][]): number { return ts.filter((t) => t[0] !== null && t[0] !== undefined).length }
export const COUNTED = counted([["a", "b"], [null, "c"], [undefined, "d"], [0, "e"]])
function nested(t: [[string, Any], string]): string { return t[0][1] !== null && t[0][1] !== undefined && typeof t[0][1] === "string" ? t[0][1] : t[1] }
function carrier(v: unknown): unknown { return v }
export const NESTED = nested([["a", carrier("b")], "c"])
export const NESTED_NUL = nested([["a", carrier(null)], "c"])

// Narrowed by a written type predicate to a type that is no kind of the carrier: the test reads the value, whatever is claimed.
interface Named { readonly name: string }
function isNamed(v: unknown): v is Named { return v !== undefined }
function claimed(xs: unknown[]): string { return isNamed(xs[0]) && xs[0] !== null ? typeof xs[0] : "no" }
export const CLAIMED_NUL = claimed([null, 1])
export const CLAIMED_NUM = claimed([1])
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function key(t: [unknown, string]): string { return isKey(t[0]) && typeof t[0] === "string" ? t[0] : t[1] }
export const KEY = key(["a", "b"])
export const KEY_NUM = key([1, "b"])
export const KEY_NUL = key([null, "b"])
// A read claimed to be a nil is at a kind of the carrier: a false claim is a model failure, not the nil's answer (T-P6-191).
function claimsNull(v: unknown): v is null { return v !== undefined }
function claimedNull(t: [unknown, string]): string { return claimsNull(t[0]) && typeof t[0] === "object" ? "null" : "no" }
export const CLAIMED_NULL = claimedNull([null, "a"])
export const CLAIMED_NULL_FALSE = claimedNull(["a", "a"])
function claimedNullTested(xs: unknown[]): string { return claimsNull(xs[0]) && xs[0] !== undefined ? "null" : "no" }
export const CLAIMED_NULL_TESTED = claimedNullTested([null, 1])
export const CLAIMED_NULL_TESTED_FALSE = claimedNullTested([1])

// An element that is no `unknown` value is not the carrier.
interface Kept { readonly name: string; readonly id: number }
function typed(xs: readonly Kept[]): string { return xs[0] !== undefined && typeof xs[0] === "object" ? xs[0].name : "none" }
export const TYPED = typed([{ name: "a", id: 1 }])
export const TYPED_ABSENT = typed([])

// A property of an `unknown` value: the test calls these two with an object.
function isRecord(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
export function property(v: unknown, k: string): string { if (!isRecord(v)) return "no"; if (v[k] !== null && v[k] !== undefined) return "some"; return "nil" }
export function propertyTagged(v: unknown, k: string): string { if (!isRecord(v)) return "no"; if (v[k] !== undefined && typeof v[k] === "number") return "num"; return "other" }
