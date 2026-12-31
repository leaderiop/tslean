// T-P6-111: module constants whose initialiser reads `typeof x` as a value, or a member of a tuple of `unknown` values. The
// tag is a string, and a member that always exists is the value it holds, `null` and `undefined` included.

/* `typeof x` as a value. */
function broken(x: unknown, n: number): number { const t = typeof x; return t === "string" ? n - 0.5 : 1 }
export const BROKEN = broken("a", 1)
export const BROKEN_NUM = broken(1, 1)
function needless(x: unknown, n: number): number { const t = typeof x; return t === "string" ? 1 : n - 0.5 }
export const NEEDLESS = needless("a", 1)
export const NEEDLESS_NUM = needless(1, 1)

function tag(x: unknown): string { return typeof x }
export const TAG_STR = tag("a")
export const TAG_NUM = tag(1)
export const TAG_BOOL = tag(false)
export const TAG_NUL = tag(null)
export const TAG_UND = tag(undefined)
export const TAG_ARR = tag(["a"])

function kindOf(x: unknown): number { switch (typeof x) { case "string": return 1; case "number": return 2; case "object": return 3; case "undefined": return 4; default: return 5 } }
export const SWITCH_STR = kindOf("a")
export const SWITCH_NUM = kindOf(1)
export const SWITCH_NUL = kindOf(null)
export const SWITCH_UND = kindOf(undefined)
export const SWITCH_BOOL = kindOf(true)

function shown(x: unknown): string { return `<${typeof x}>` }
export const SHOWN = shown(1)
function sameTag(x: unknown, y: unknown): boolean { return typeof x === typeof y }
export const SAME = sameTag("a", "b")
export const DIFFERENT = sameTag("a", 1)

function optionTag(x: string | undefined): string { return typeof x }
export const OPTION_STR = optionTag("a")
export const OPTION_UND = optionTag(undefined)
function nullTag(x: number | null): string { return typeof x }
export const NULL_NUM = nullTag(1)
export const NULL_NUL = nullTag(null)
function unionTag(x: string | number): string { return typeof x }
export const UNION_STR = unionTag("a")
export const UNION_NUM = unionTag(1)
function recordTag(x: { readonly a: string }): string { return typeof x }
export const RECORD = recordTag({ a: "b" })
function arrayTag(x: readonly number[]): string { return typeof x }
export const ARRAY = arrayTag([1])
export const TOP = typeof 1

/* A member of a tuple. */
function first(t: [unknown, string]): boolean { const x = t[0]; return x === null }
export const TUPLE_NUL = first([null, "a"])
export const TUPLE_UND = first([undefined, "a"])
export const TUPLE_STR = first(["b", "a"])
function missing(t: [unknown, string]): boolean { return t[0] === undefined }
export const DIRECT_UND = missing([undefined, "a"])
export const DIRECT_NUL = missing([null, "a"])
function second(t: readonly [string, unknown]): string { const x = t[1]; return typeof x }
export const SECOND_NUL = second(["a", null])
export const SECOND_UND = second(["a", undefined])
type Pair = [unknown, string]
type Any = unknown
function aliased(t: Pair): boolean { const x = t[0]; return x === undefined }
export const ALIASED = aliased([undefined, "a"])
function aliasedMember(t: [Any, string]): boolean { const x = t[0]; return x === undefined }
export const ALIASED_MEMBER = aliasedMember([undefined, "a"])
function pattern(t: [unknown, string]): string { const [a, b] = t; return a === null ? b : "no" }
export const PATTERN = pattern([null, "a"])
function letMember(t: [unknown, string]): boolean { let x = t[0]; return x === undefined }
export const LET = letMember([undefined, "a"])
function passed(t: [unknown, string]): string { return tag(t[0]) }
export const ARGUMENT = passed([undefined, "a"])
function local(t: [unknown, string]): number { const x = t[0]; return typeof x === "string" ? x.length : -1 }
export const LOCAL_STR = local(["abc", "a"])
export const LOCAL_UND = local([undefined, "a"])

/* A member that is an option keeps its narrowing. */
function undefinedOr(x: string | undefined): [string | undefined, string] { return [x, "a"] }
function nullOr(x: string | null): [string | null, string] { return [x, "a"] }
function optional(t: [string | undefined, string]): string { const x = t[0]; return x === undefined ? t[1] : x }
export const OPTIONAL_UND = optional(undefinedOr(undefined))
export const OPTIONAL_STR = optional(undefinedOr("b"))
function narrowed(t: [string | undefined, string]): number { return t[0] !== undefined ? t[0].length : -1 }
export const NARROWED_UND = narrowed(undefinedOr(undefined))
export const NARROWED_STR = narrowed(undefinedOr("bc"))
function narrowedNull(t: [string | null, string]): number { return t[0] !== null ? t[0].length : -1 }
export const NARROWED_NUL = narrowedNull(nullOr(null))
export const NARROWED_NULL_STR = narrowedNull(nullOr("bc"))
function narrowedLet(t: [string | undefined, string]): number { if (t[0] !== undefined) { const x = t[0]; return x.length } return -1 }
export const NARROWED_LET = narrowedLet(undefinedOr("bc"))
function plain(t: [number, string]): number { const x = t[0]; return x + 1 }
export const PLAIN = plain([1, "a"])

// The test replaces the condition of each `?:` and `if` of the `lie…` functions by `true`, so a member is read at a type it does
// not hold: Lean fails there, and so does the run.
function lieUndefined(t: [string | undefined, string]): number { return t[0] !== undefined ? t[0].length : -1 }
export const LIE_UND = lieUndefined(undefinedOr(undefined))
function lieNull(t: [string | null, string]): number { return t[0] !== null ? t[0].length : -1 }
export const LIE_NUL = lieNull(nullOr(null))
function lieLet(t: [string | undefined, string]): number { if (t[0] !== undefined) { const x = t[0]; return x.length } return -1 }
export const LIE_LET = lieLet(undefinedOr(undefined))
function orUndefined(x: string | undefined): [string, string | undefined] { return ["a", x] }
function lieSecond(t: [string, string | undefined]): number { return t[1] !== undefined ? t[1].length : -1 }
export const LIE_SECOND = lieSecond(orUndefined(undefined))
