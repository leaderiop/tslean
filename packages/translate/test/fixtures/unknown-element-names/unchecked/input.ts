// T-P6-100 with `noUncheckedIndexedAccess` off: an element of `unknown[]` read in place. The checker types it `unknown`, which
// admits `undefined`, so the read is that value, absent or not, wherever the use takes `undefined`.

function show(v: unknown): string { return typeof v }
function weight(v: unknown): number { return typeof v === "string" ? v.length : v === undefined ? 100 : v === null ? 10 : 0 }

export function argument(xs: unknown[], i: number): string { return show(xs[i]) }
export function lambda(xs: unknown[], i: number): number { const f = (v: unknown): number => (v === undefined ? 1 : v === null ? 2 : 3); return f(xs[i]) }
export function optionalParameter(xs: unknown[], i: number): string { const f = (v?: unknown): string => typeof v; return f(xs[i]) }
export function loop(xs: unknown[]): number { let n = 0; for (let i = 0; i < xs.length; i++) n += weight(xs[i]); return n }
export function pastEnd(xs: unknown[]): number { let n = 0; for (let i = 0; i <= xs.length; i++) n += weight(xs[i]); return n }
export function arrow(xs: unknown[], is: number[]): string[] { return is.map((i) => show(xs[i])) }
export function readonly(xs: readonly unknown[], i: number): string { return show(xs[i]) }
export function aliased(xs: Any[], i: number): string { return show(xs[i]) }
type Any = unknown
export function inner(xss: unknown[][], i: number): string { const xs = xss[i]; return xs === undefined ? "none" : show(xs[0]) }
function same<T>(v: T): T { return v }
export function generic(xs: unknown[], i: number): unknown { return same(xs[i]) }
export function includes(xs: unknown[], i: number, ys: unknown[]): boolean { return ys.includes(xs[i]) }

// The tests in place. Read as an option of the element, `=== undefined` was false for an element that is `undefined`, and
// `=== null` was the constant `false`.
export function isUndef(xs: unknown[], i: number): boolean { return xs[i] === undefined }
export function notUndef(xs: unknown[], i: number): boolean { return undefined !== xs[i] }
export function isNull(xs: unknown[], i: number): boolean { return xs[i] === null }
export function notNull(xs: unknown[], i: number): boolean { return null !== xs[i] }
export function tag(xs: unknown[], i: number): string { return typeof xs[i] }
export function isString(xs: unknown[], i: number): boolean { return typeof xs[i] === "string" }
export function typeofUndef(xs: unknown[], i: number): boolean { return typeof xs[i] === "undefined" }
export function kind(xs: unknown[], i: number): number { switch (typeof xs[i]) { case "string": return 1; case "undefined": return 2; default: return 3 } }
export function array(xs: unknown[], i: number): boolean { return Array.isArray(xs[i]) }
export function undefinedArgument(xs: unknown[]): number { return xs[0] === undefined ? weight(xs[0]) : -1 }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
export function property(v: unknown, k: string): string { return isObject(v) ? show(v[k]) : "no" }
export function propertyTag(v: unknown, k: string): string { return isObject(v) ? typeof v[k] : "no" }
export function propertyUndef(v: unknown, k: string): boolean { return isObject(v) && v[k] === undefined }
export function propertyNull(v: unknown, k: string): boolean { return isObject(v) && v[k] === null }

// Refused by the front end (`TSL-E246`): a name, and a read at a type the checker narrowed.
export function refusedName(xs: unknown[], i: number): boolean { const x = xs[i]; return x === undefined }
export function refusedPattern(xs: unknown[]): boolean { const [x] = xs; return x === undefined }
export function refusedNarrowed(xs: unknown[], i: number): string { return xs[i] === undefined ? "undefined" : typeof xs[i] }
// Narrowed to a kind (`string`, the option of it with the flag off) and passed at an `unknown` parameter: the carrier (T-P6-198).
export function narrowedArgument(xs: unknown[]): number { return typeof xs[0] === "string" ? weight(xs[0]) : -1 }
