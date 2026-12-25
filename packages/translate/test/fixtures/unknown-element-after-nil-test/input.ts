// T-P6-198: an element of `unknown[]`, a tuple member of type `unknown` and a property of an `unknown` object, passed whole, bound to a
// `const` or given to `Array.isArray` where an earlier test of the same read left `{}`, `{} | null` or `{} | undefined`. Each constant
// calls one of the functions; the test compares Node's value of it with the emitted Lean.

type Any = unknown
function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }
function showAny(v: Any): string { return Array.isArray(v) ? "list" : show(v) }

// Passed at an `unknown` place.
function passed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? show(xs[0]) : "no" }
export const PASSED = passed(["a"])
export const PASSED_NUM = passed([0])
export const PASSED_ARR = passed([["a"], ["b"]])
export const PASSED_NUL = passed([null, 1])
export const PASSED_ABSENT = passed([])
function passedNil(t: [unknown, string]): string { return t[0] !== null ? show(t[0]) : t[1] }
export const PASSED_NIL = passedNil(["a", "b"])
export const PASSED_NIL_UND = passedNil([undefined, "b"])
export const PASSED_NIL_NUL = passedNil([null, "b"])
function passedNull(xs: readonly unknown[]): string { return xs[0] !== undefined ? showAny(xs[0]) : "absent" }
export const PASSED_NULL = passedNull([null, 1])
export const PASSED_NULL_ARR = passedNull([["a"], ["b"]])
export const PASSED_NULL_ABSENT = passedNull([])
function annotated(xs: unknown[]): string { if (xs[0] === null) return "no"; const x: unknown = xs[0]; return show(x) }
export const ANNOTATED = annotated([true])
export const ANNOTATED_UND = annotated([undefined, 1])
export const ANNOTATED_NUL = annotated([null, 1])
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function predicate(xs: unknown[]): string { return xs[0] !== undefined && isKey(xs[0]) && typeof xs[0] === "string" ? xs[0] : "no" }
export const PREDICATE = predicate(["a"])
export const PREDICATE_NUM = predicate([1])
export const PREDICATE_NUL = predicate([null, 1])
export const PREDICATE_ABSENT = predicate([])
function passedAt(xs: unknown[], i: number): string { return xs[i + 1] === null ? "null" : show(xs[i + 1]) }
export const PASSED_AT = passedAt(["a", "b"], 0)
export const PASSED_AT_NUL = passedAt(["a", null], 0)
export const PASSED_AT_OUT = passedAt(["a", "b"], 1)

// Bound to a `const`: the name is tested, narrowed and passed as one declared `unknown`.
function bound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; return typeof x === "string" ? x : "other" } return "nil" }
export const BOUND = bound(["a"])
export const BOUND_NUM = bound([1])
export const BOUND_NUL = bound([null, "a"])
export const BOUND_ABSENT = bound([])
function boundNil(t: [unknown, string]): string { if (t[0] !== null) { const x = t[0]; return x === undefined ? t[1] : show(x) } return "null" }
export const BOUND_NIL = boundNil([1, "b"])
export const BOUND_NIL_UND = boundNil([undefined, "b"])
export const BOUND_NIL_NUL = boundNil([null, "b"])
function boundNull(xs: unknown[]): string { if (xs[0] !== undefined) { const x = xs[0]; if (null !== x) return typeof x; return "null" } return "absent" }
export const BOUND_NULL = boundNull([null, 1])
export const BOUND_NULL_NUM = boundNull([1])
export const BOUND_NULL_ABSENT = boundNull([])
function boundList(xs: unknown[]): string { if (xs[0] !== undefined) { const x = xs[0]; return Array.isArray(x) ? "list" : typeof x } return "absent" }
export const BOUND_LIST = boundList([["a", "b"], ["c"]])
export const BOUND_LIST_STR = boundList(["ab"])
export const BOUND_LIST_NUL = boundList([null, 1])
function boundKey(xs: unknown[]): string { if (isKey(xs[0])) { const x = xs[0]; return typeof x === "number" ? "num" : x } return "no" }
export const BOUND_KEY = boundKey(["a"])
export const BOUND_KEY_NUM = boundKey([1])
export const BOUND_KEY_NUL = boundKey([null, "a"])
function closure(xs: unknown[], ys: string[]): string[] { if (xs[0] !== null) { const x = xs[0]; return ys.map((y) => (typeof x === "string" ? y + x : y)) } return [] }
export const CLOSURE = closure(["a"], ["p", "q"]).length
export const CLOSURE_NUL = closure([null, "a"], ["p", "q"]).length
function mapped(xss: unknown[][]): number { return xss.filter((xs) => { if (xs[0] === undefined) return false; const x = xs[0]; return typeof x === "string" }).length }
export const MAPPED = mapped([["a"], [1], [], [null, "b"], ["c"]])

// A written type predicate may be false of the value: a read of the name at the kind it claims is checked.
function claimsString(v: unknown): v is string { return v !== undefined }
function claimed(xs: unknown[]): string { if (xs[0] !== null) { const x = xs[0]; return claimsString(x) ? x : "undefined" } return "null" }
export const CLAIMED = claimed(["a"])
export const CLAIMED_UND = claimed([undefined, 1])
export const CLAIMED_FALSE = claimed([1])
function claimedPassed(xs: unknown[]): string { if (xs[0] !== null) { const x = xs[0]; return claimsString(x) ? show(x) : "undefined" } return "null" }
export const CLAIMED_PASSED = claimedPassed(["a"])
export const CLAIMED_PASSED_FALSE = claimedPassed([1])

// A name that is no `unknown` value is converted where it is passed.
function optional(o: string | undefined): string { return show(o) }
export const OPTIONAL = optional("a")
export const OPTIONAL_UND = optional(undefined)

// Given to `Array.isArray`.
function list(xs: unknown[]): string { return xs[0] !== undefined && Array.isArray(xs[0]) ? "list" : "no" }
export const LIST = list([["a"], ["b"]])
export const LIST_STR = list(["a"])
export const LIST_NUL = list([null, "a"])
export const LIST_ABSENT = list([])
function listMember(t: [unknown, string]): string { return t[0] !== null && Array.isArray(t[0]) ? "list" : "no" }
export const LIST_MEMBER = listMember([["a"], "b"])
export const LIST_MEMBER_STR = listMember(["a", "b"])
export const LIST_MEMBER_NUL = listMember([null, "b"])
function listLength(xs: unknown[]): number { return xs[0] !== null && xs[0] !== undefined && Array.isArray(xs[0]) ? xs[0].length : -1 }
export const LIST_LENGTH = listLength([["a", "b"], ["c"]])
export const LIST_LENGTH_NUM = listLength([1])
export const LIST_LENGTH_ABSENT = listLength([])

// A property of an `unknown` value: the test calls these with an object.
function isRecord(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
export function propertyPassed(v: unknown, k: string): string { if (!isRecord(v)) return "no"; if (v[k] !== null) return show(v[k]); return "nil" }
export function propertyBound(v: unknown, k: string): string { if (!isRecord(v)) return "no"; if (v[k] === undefined) return "undefined"; const x = v[k]; return x === null ? "null" : typeof x === "string" ? x : "other" }
export function propertyList(v: unknown, k: string): string { if (!isRecord(v)) return "no"; if (v[k] !== null && Array.isArray(v[k])) return "list"; return "other" }
// A name of the name (T-P6-215).
function rebound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; const y = x; return typeof y } return "nil" }
export const REBOUND = rebound(["a"])
export const REBOUND_NUM = rebound([1])
export const REBOUND_NUL = rebound([null, "a"])
