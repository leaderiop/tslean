// T-P6-202: a `const` bound to an `unknown` element where a nil test of that element left `{}`, `{} | null` or `{} | undefined`, read
// after `Array.isArray` as the list it is. Each constant calls one of the functions; the test compares Node's value of it with the
// emitted Lean.

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }

function named(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 }
export const NAMED = named([["a", "b"], ["c"]])
export const NAMED_EMPTY = named([rebuilt([])])
export const NAMED_STR = named(["ab"])
export const NAMED_NUL = named([null, "a"])
export const NAMED_ABSENT = named([])
function readonlyList(xs: readonly unknown[]): number { if (xs[0] !== undefined) { const x = xs[0]; return Array.isArray(x) ? x.length : -1 } return -2 }
export const READONLY = readonlyList([["a", "b"], ["c"]])
export const READONLY_NUL = readonlyList([null, 1])
export const READONLY_ABSENT = readonlyList([])
function member(t: [unknown, string]): number { if (t[0] !== null) { const x = t[0]; return Array.isArray(x) ? x.length : -1 } return -2 }
export const MEMBER = member([["a", "b"], "c"])
export const MEMBER_UND = member([undefined, "c"])
export const MEMBER_NUL = member([null, "c"])
function parenthesised(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = ((xs[0])); if (Array.isArray((x))) return (x).length } return -1 }
export const PARENTHESISED = parenthesised([["a", "b"], ["c"]])
export const PARENTHESISED_NUM = parenthesised([1])
function negated(xs: unknown[]): number { if (xs[0] === null || xs[0] === undefined) return -2; const x = xs[0]; if (!Array.isArray(x)) return -1; return x.length }
export const NEGATED = negated([["a", "b", "c"], ["d"]])
export const NEGATED_STR = negated(["a"])
export const NEGATED_NUL = negated([null, "a"])
function at(xs: unknown[], i: number): number { if (xs[i] === undefined) return -2; const x = xs[i]; return Array.isArray(x) ? x.length : -1 }
export const AT = at([["a"], ["b", "c"]], 1)
export const AT_STR = at(["b"], 0)
export const AT_OUT = at([["a"], ["b"]], 2)

// The elements of the list are `unknown` values.
function head(ys: unknown[]): string { return show(ys[0]) }
function first(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return head(x) } return "no" }
export const FIRST = first([["a", "b"], ["c"]])
export const FIRST_NUM = first([[1], [2]])
export const FIRST_ABSENT = first([rebuilt([])])
export const FIRST_STR = first(["ab"])
function whole(xs: unknown[]): string { if (xs[0] !== null) { const x = xs[0]; return Array.isArray(x) ? show(x) : typeof x } return "null" }
export const WHOLE = whole([["a"], ["b"]])
export const WHOLE_NUM = whole([1])
export const WHOLE_NUL = whole([null, 1])
function again(xs: unknown[]): string { if (xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return Array.isArray(x) && x !== null ? typeof x : "no" } return "other" }
export const AGAIN = again([["a"], ["b"]])
export const AGAIN_STR = again(["a"])
function rebuilt(xs: unknown[]): unknown[] { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x } return [] }
export const REBUILT = rebuilt([["a", "b"], ["c"]]).length
export const REBUILT_STR = rebuilt(["ab"]).length
function closure(xs: unknown[], ns: number[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return ns.map((n) => n + x.length).length + x.length } return -1 }
export const CLOSURE = closure([["a", "b"], ["c"]], [1, 2, 3])
export const CLOSURE_NUM = closure([1], [1, 2, 3])
function shorthand(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) { const o: { readonly x: unknown[] } = { x }; return o.x.length } } return -1 }
export const SHORTHAND = shorthand([["a", "b"], ["c"]])
export const SHORTHAND_STR = shorthand(["ab"])
function annotated(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x: {} = xs[0]; if (Array.isArray(x)) return x.length } return -1 }
export const ANNOTATED = annotated([["a", "b"], ["c"]])
export const ANNOTATED_STR = annotated(["ab"])

// A name the checker narrowed to `object` is no list: it is read at the carrier.
function objects(xs: unknown[]): string { if (xs[0] !== undefined) { const x = xs[0]; if (typeof x === "object") return show(x) } return "other" }
export const OBJECTS = objects([["a"], ["b"]])
export const OBJECTS_NUL = objects([null, 1])
export const OBJECTS_STR = objects(["a"])
// A name of the name (T-P6-215).
function rebound(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; const y = x; if (Array.isArray(y)) return y.length } return -1 }
export const REBOUND = rebound([["a", "b"], ["c"]])
export const REBOUND_STR = rebound(["ab"])
export const REBOUND_NUL = rebound([null, ["a"]])
