// T-P6-107: a plain object as an `unknown` value. The translator has no conversion that builds the carrier from a record, so the
// constant is refused before its run; the test runs the initialiser alone.

function isObject(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
function size(r: Record<string, unknown>): number { return 3 }
function take(v: unknown): number { return isObject(v) ? size(v) : 0 }
export const OBJECT = take({ a: "x" })
