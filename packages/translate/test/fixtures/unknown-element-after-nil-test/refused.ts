// T-P6-198: a name bound to an `unknown` element where a nil test or a type predicate left a type that is no kind of the carrier, used
// at that type: neither a test, nor a read at a kind, nor a value at an `unknown` place. It has no emission.

interface Named { readonly name: string }
function isNamed(v: unknown): v is Named { return v !== undefined }
function isCall(v: unknown): v is () => string { return v !== undefined }
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function isOptional(v: unknown): v is string | undefined { return typeof v === "string" || v === undefined }
function isWhen(v: unknown): v is Date | string { return v !== undefined }
function nameOf(n: Named): string { return n.name }
export function field(xs: unknown[]): string { if (isNamed(xs[0])) { const x = xs[0]; return x.name } return "" }
export function argument(xs: unknown[]): string { if (isNamed(xs[0])) { const x = xs[0]; return nameOf(x) } return "" }
export function called(xs: unknown[]): string { if (isCall(xs[0])) { const x = xs[0]; return x() } return "" }
export function compared(xs: unknown[]): boolean { if (isKey(xs[0])) { const x = xs[0]; return x === "a" } return false }
export function switched(xs: unknown[]): string { if (isKey(xs[0])) { const x = xs[0]; switch (x) { case "a": return "a"; default: return "other" } } return "" }
export function dated(xs: unknown[]): boolean { if (isWhen(xs[0])) { const x = xs[0]; return x instanceof Date } return false }
export function defaulted(xs: unknown[]): string { if (isOptional(xs[0])) { const x = xs[0]; return x ?? "d" } return "" }
export function truthy(xs: unknown[]): string { if (xs[0] !== null) { const x = xs[0]; return x ? "t" : "f" } return "" }
export function returned(xs: unknown[]): {} { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; return x } return "" }
// The front end reads the name of a list at `{}` too (an element in place is read at the list).
export function listed(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 }
export function rebound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; const y = x; return typeof y } return "" }
// A `let` may be given a value of the recorded type, and its declaration keeps it.
export function assigned(xs: unknown[]): string { if (isKey(xs[0])) { let x = xs[0]; x = "b"; return typeof x } return "" }
// The left operand of `??` is unwrapped at its own type, also where the result lands at an `unknown` place.
function show(v: unknown): string { return v === null ? "null" : typeof v }
export function defaultedInPlace(xs: unknown[]): string { return isOptional(xs[0]) ? show(xs[0] ?? null) : "" }
