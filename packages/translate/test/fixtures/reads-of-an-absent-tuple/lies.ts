// T-P6-216: a false claim of a written type predicate about a member of a tuple that may be absent is a model failure, never a value
// of the other kind, so a constant whose initialiser makes one is refused where it is written.

type N<T> = T | null | undefined
type K = readonly [string | number, boolean]
type U = readonly [string, unknown]

function isBig(v: string | number | undefined): v is number { return typeof v === "number" && v > 9 }
function isString(v: unknown): v is string { return v !== null }

export function member(t: N<K>): string | undefined { return isBig(t?.[0]) ? "big" : t?.[0] }
export function unknownMember(t: N<U>): string { return isString(t?.[1]) ? t?.[1] : "null" }
// The claim is judged by the type of the member it is about, not of the first one.
export function second(t: N<readonly [boolean, string | number]>): string | undefined { return isBig(t?.[1]) ? "big" : t?.[1] }

export const TRUE = member(["a", true])
export const TRUE_BIG = member([10, true])
export const TRUE_ABSENT = member(null)
export const LIE = member([4, true])
export const TRUE_UNKNOWN = unknownMember(["a", "b"])
export const TRUE_NULL = unknownMember(["a", null])
export const LIE_UNKNOWN = unknownMember(["a", 7])
export const LIE_UNKNOWN_ABSENT = unknownMember(null)
export const TRUE_SECOND = second([true, "b"])
export const LIE_SECOND = second([true, 4])
