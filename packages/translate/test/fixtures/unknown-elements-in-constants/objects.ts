// T-P6-107: a plain object as an `unknown` value. A literal at the place is the plain object of the carrier (T-P6-218); a record held
// by a name has no conversion to it, so its constant is refused before its run, and the test runs the initialiser alone.

function isObject(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
function size(r: Record<string, unknown>): number { return 3 }
function take(v: unknown): number { return isObject(v) ? size(v) : 0 }
export const OBJECT = take({ a: "x" })
function named(): number { const o = { a: "x" }; return take(o) }
export const NAMED = named()
