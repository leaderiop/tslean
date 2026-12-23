// T-P6-107: module constants whose initialiser reads elements of `unknown[]`. `null`, `undefined` and an element that is not
// there are values of the carrier: the reference run of the constant completes with them, as Lean does.

function kind(xs: unknown[], i: number): string { const x = xs[i]; if (typeof x === "string") return x; if (typeof x === "number") return "number"; if (typeof x === "boolean") return x ? "true" : "false"; if (x === null) return "null"; if (x === undefined) return "undefined"; return Array.isArray(x) ? "array" : "object" }
export const STR = kind(["a"], 0)
export const NUL = kind([null], 0)
export const UND = kind([undefined], 0)
export const MISS = kind(["a"], 5)
export const NEGATIVE = kind(["a"], -1)
export const FRACTION = kind(["a"], 0.5)
export const EMPTY = kind([], 0)
export const NUM = kind([1], 0)
export const BOOL = kind([false], 0)
export const ARR = kind([["a"]], 0)

function letName(xs: unknown[], i: number): number { let x = xs[i]; if (x === null) return 0; return x === undefined ? 1 : 2 }
export const LET_NUL = letName([null], 0)
export const LET_MISS = letName([null], 1)

function pattern(xs: unknown[]): string { const [a, b] = xs; return a === null && b === undefined ? "both" : "no" }
export const PATTERN = pattern([null])

type Any = unknown
function aliased(xs: Any[], i: number): boolean { const x = xs[i]; return x === undefined }
export const ALIASED = aliased([1], 1)

function direct(xs: unknown[], i: number): boolean { return xs[i] === undefined }
export const DIRECT_NUL = direct([null], 0)
export const DIRECT_MISS = direct([null], 1)

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : "other" }
function argument(xs: unknown[], i: number): string { return show(xs[i]) }
export const ARGUMENT_NUL = argument([null], 0)
export const ARGUMENT_MISS = argument([null], 1)

function directNull(xs: unknown[]): boolean { if (xs[0] === null) { const x = xs[0]; return x === null } return false }
export const DIRECT_NULL_KIND = directNull([null])
function directString(xs: unknown[]): number { return typeof xs[0] === "string" ? xs[0].length : -1 }
export const DIRECT_STRING = directString(["ab"])
export const DIRECT_STRING_MISS = directString([])
function sum(xs: unknown[]): number { return typeof xs[0] === "number" && typeof xs[1] === "number" ? xs[0] + xs[1] : -1 }
export const DIRECT_NUMBERS = sum([1, 2])
function flag(xs: unknown[]): boolean { return typeof xs[0] === "boolean" ? !xs[0] : false }
export const DIRECT_BOOL = flag([false])
function count(xs: unknown[], i: number): number { const x = xs[i]; if (Array.isArray(x)) return x.length; return -1 }
export const ARRAY_NAME = count([["a", "b"]], 0)

// An element of any other type keeps its option: tested, the absent one is `undefined`; read as a value, it is refused.
function absent(xs: number[], i: number): boolean { const x = xs[i]; return x === undefined }
export const NUMBER_ABSENT = absent([1], 3)
function firstOf(xs: number[], i: number): number { const x = xs[i]; return x! }
export const NUMBER_MISS = firstOf([1], 3)

// The test replaces the condition of each `?:` and `if` of the `lie…` functions by `true`: the value is then read at a kind it does not
// hold, which no program TypeScript accepts and the front end extracts does.
function lieStr(xs: unknown[], i: number): string { const x = xs[i]; return typeof x === "string" ? x : "no" }
export const LIE_STR = lieStr(["a"], 0)
export const LIE_STR_MISS = lieStr([], 0)
export const LIE_STR_NUL = lieStr([null], 0)
function lieNum(xs: unknown[], i: number): number { const x = xs[i]; return typeof x === "number" ? x : 0 }
export const LIE_NUM = lieNum([1], 0)
export const LIE_NUM_NUL = lieNum([null], 0)
function lieBool(xs: unknown[], i: number): boolean { const x = xs[i]; return typeof x === "boolean" ? x : false }
export const LIE_BOOL = lieBool([true], 0)
export const LIE_BOOL_UND = lieBool([undefined], 0)
function lieList(xs: unknown[], i: number): number { const x = xs[i]; return Array.isArray(x) ? x.length : 0 }
export const LIE_LIST = lieList([["a"]], 0)
export const LIE_LIST_STR = lieList(["a"], 0)
function lieNul(xs: unknown[], i: number): null | string { const x = xs[i]; return x === null ? x : "no" }
export const LIE_NUL = lieNul([null], 0)
export const LIE_NUL_MISS = lieNul([], 0)
function lieUnd(xs: unknown[], i: number): undefined | string { const x = xs[i]; return x === undefined ? x : "no" }
export const LIE_UND = lieUnd([], 0)
export const LIE_UND_NUL = lieUnd([null], 0)
function isObject(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
function size(r: Record<string, unknown>): number { return 3 }
function lieRecord(xs: unknown[], i: number): number { const x = xs[i]; return isObject(x) ? size(x) : 0 }
export const LIE_RECORD_ARR = lieRecord([[null]], 0)
function lieDirect(xs: unknown[]): string { return typeof xs[0] === "string" ? xs[0] : "no" }
export const LIE_DIRECT = lieDirect(["a"])
export const LIE_DIRECT_NUL = lieDirect([null])
export const LIE_DIRECT_MISS = lieDirect([])
function lieArgument(v: unknown): string { return typeof v === "string" ? v : "no" }
export const LIE_ARGUMENT = lieArgument("a")
export const LIE_ARGUMENT_NUL = lieArgument(null)
function lieAlias(v: Any): string { return typeof v === "string" ? v : "no" }
export const LIE_ALIAS_NUL = lieAlias(null)
// A property of an array: only the literal `true` lets the read reach one.
function lieEntry(v: unknown, k: string): string { return isObject(v) ? show(v[k]) : "no" }
export const LIE_ENTRY = lieEntry(["a"], "1")
// An element of any other type, absent where it is read as a value: in place, and through a name that keeps its option.
function lieNumber(xs: number[]): number { return xs[0] !== undefined ? xs[0] : 0 }
export const LIE_NUMBER = lieNumber([1])
export const LIE_NUMBER_MISS = lieNumber([])
function lieNumberName(xs: number[]): number { if (xs[0] !== undefined) { const x = xs[0]; return x } return 0 }
export const LIE_NUMBER_NAME = lieNumberName([1])
export const LIE_NUMBER_NAME_MISS = lieNumberName([])
