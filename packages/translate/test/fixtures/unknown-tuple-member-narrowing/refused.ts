// T-P6-149: a member of type `unknown` read at a type the carrier has no extraction for.

function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function text(k: string | number): string { return typeof k === "string" ? k : "number" }
export function either(t: [unknown, string]): string { return isKey(t[0]) ? text(t[0]) : t[1] }

// Read where a nil test left a type that is not a kind (`{} | null`): the test of its tag has no emission, and never a constant answer.
export function tagged(t: [unknown, string]): string { return t[0] !== undefined && typeof t[0] === "number" ? "num" : "no" }
