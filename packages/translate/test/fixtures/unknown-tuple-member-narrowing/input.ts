// T-P6-149: a member of type `unknown` of a tuple, read in place at the kind the checker narrowed it to. Each constant calls one of
// the functions; the test compares Node's value of it with the emitted Lean.

type Any = unknown
type Pair = [unknown, string]

function str(t: [unknown, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const STR = str(["abc", "a"])
export const STR_NUM = str([1, "a"])
export const STR_NUL = str([null, "a"])
export const STR_UND = str([undefined, "a"])
function num(t: [string, unknown]): number { return typeof t[1] === "number" ? t[1] + 1 : -1 }
export const NUM = num(["a", 2])
export const NUM_STR = num(["a", "2"])
function bool(t: [string, unknown, string]): boolean { return typeof t[1] === "boolean" ? !t[1] : true }
export const BOOL = bool(["a", true, "b"])
export const BOOL_STR = bool(["a", "true", "b"])
function isList(v: unknown): v is unknown[] { return Array.isArray(v) }
function list(t: [unknown, unknown]): number { return isList(t[1]) ? t[1].length : -1 }
export const LIST = list([1, ["a", "b"]])
export const LIST_STR = list([["a"], "ab"])
function nul(t: [unknown, string]): null | string { return t[0] === null ? t[0] : "no" }
export const NUL = nul([null, "a"]) === null
export const NUL_UND = nul([undefined, "a"]) === null
function und(t: [unknown, string]): undefined | string { return t[0] === undefined ? t[0] : "no" }
export const UND = und([undefined, "a"]) === undefined
export const UND_NUL = und([null, "a"]) === undefined
function isA(v: unknown): v is "a" { return typeof v === "string" && v === "a" }
function lit(t: [unknown, string]): string { return isA(t[0]) ? t[0] : t[1] }
export const LIT = lit(["a", "b"])
export const LIT_OTHER = lit(["c", "b"])
function isObject(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
function size(r: Record<string, unknown>): number { return 3 }
function record(t: [unknown, string]): number { return isObject(t[0]) ? size(t[0]) : 0 }
export const RECORD_STR = record(["a", "b"])

function branch(t: [unknown, string]): number { if (typeof t[0] === "string") return t[0].length; return -1 }
export const BRANCH = branch(["abcd", "a"])
export const BRANCH_NUM = branch([4, "a"])
function after(t: [unknown, string]): string { if (typeof t[0] !== "string") return "no"; const s = t[0]; return s + t[1] }
export const AFTER = after(["x", "y"])
export const AFTER_NUL = after([null, "y"])
function both(t: [unknown, unknown]): number { if (typeof t[0] === "number" && typeof t[1] === "number") { return t[0] - t[1] } return -1 }
export const BOTH = both([5, 3])
export const BOTH_STR = both([5, "3"])
function and(t: [unknown, string]): boolean { return typeof t[0] === "string" && t[0] === t[1] }
export const AND = and(["a", "a"])
export const AND_NUL = and([null, "a"])
function operand(t: [unknown, string]): boolean { return typeof t[0] === "boolean" && t[0] }
export const OPERAND = operand([true, "a"])
export const OPERAND_NUM = operand([1, "a"])

function lambda(ts: [unknown, string][]): string[] { return ts.map((t) => (typeof t[0] === "string" ? t[0] : t[1])) }
export const LAMBDA = lambda([["a", "b"], [1, "c"]])
function lambdaBlock(ts: [unknown, string][]): string[] { return ts.map((t) => { if (typeof t[0] === "string") { return t[0] } return t[1] }) }
export const LAMBDA_BLOCK = lambdaBlock([["a", "b"], [null, "c"]])
function lambdaKept(t: readonly [unknown, string], xs: string[]): string[] { if (typeof t[0] === "string") { return xs.map((x) => (typeof t[0] === "string" ? t[0] : x)) } return xs }
export const LAMBDA_KEPT = lambdaKept(["z", "b"], ["c", "d"])

function alias(t: Pair): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const ALIAS = alias(["ab", "a"])
function aliasMember(t: [Any, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const ALIAS_MEMBER = aliasMember(["abc", "a"])
function carrier(v: unknown): unknown { return v }
function single(t: [unknown]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const SINGLE = single([carrier("ab")])
function nested(t: [[string, unknown], string]): number { return typeof t[0][1] === "string" ? t[0][1].length : -1 }
export const NESTED = nested([["a", carrier("bcd")], "a"])
interface Holder { readonly pair: readonly [unknown, string] }
function held(h: Holder): number { return typeof h.pair[0] === "string" ? h.pair[0].length : -1 }
export const HELD = held({ pair: ["abc", "a"] })
interface Maybe { readonly pair: readonly [unknown, string] | undefined }
function bound(m: Maybe): number { return m.pair !== undefined && typeof m.pair[0] === "string" ? m.pair[0].length : -1 }
export const BOUND = bound({ pair: ["abcde", "a"] })
export const BOUND_ABSENT = bound({ pair: undefined })

// Not narrowed: the member is the carrier itself.
function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : "other" }
function whole(t: [unknown, string]): string { return show(t[0]) }
export const WHOLE_UND = whole([undefined, "a"])
export const WHOLE_STR = whole(["a", "a"])
function wholeAlias(ts: [Any, string][]): string[] { return ts.map((t) => show(t[0])) }
export const WHOLE_ALIAS = wholeAlias([[null, "a"], [1, "b"]])

// The test replaces the condition of each `?:` and `if` of the `lie…` functions by `true`: the member is then read at a kind it does
// not hold, a model failure.
function lieStr(t: [unknown, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const LIE_STR = lieStr(["ab", "a"])
export const LIE_STR_NUM = lieStr([1, "a"])
export const LIE_STR_UND = lieStr([undefined, "a"])
function lieNum(t: [string, unknown]): number { if (typeof t[1] === "number") { return t[1] } return 0 }
export const LIE_NUM = lieNum(["a", 7])
export const LIE_NUM_STR = lieNum(["a", "7"])
function lieNul(t: [unknown, string]): null | string { return t[0] === null ? t[0] : "no" }
export const LIE_NUL_UND = lieNul([undefined, "a"]) === null
