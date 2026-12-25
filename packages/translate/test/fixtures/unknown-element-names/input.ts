// T-P6-100: a name bound to an element of `unknown[]`. `unknown | undefined` is `unknown`: an element that is not there is
// the value `undefined`, one of the values the element may hold.

export function str(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
export function num(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "number") return x; return -1 }
export function bool(xs: unknown[], i: number): boolean { const x = xs[i]; if (typeof x === "boolean") return !x; return false }
export function isNull(xs: unknown[], i: number): number { const x = xs[i]; if (x === null) return 1; return 0 }
export function isUndef(xs: unknown[], i: number): number { const x = xs[i]; if (x === undefined) return 1; return 0 }
export function notUndef(xs: unknown[], i: number): number { const x = xs[i]; if (x !== undefined) return 1; return 0 }
export function typeofUndef(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "undefined") return 1; return 0 }
export function nullOf(xs: unknown[], i: number): null | string { const x = xs[i]; if (x === null) return x; return "other" }
export function undefOf(xs: unknown[], i: number): undefined | string { const x = xs[i]; if (x === undefined) return x; return "other" }
export function tag(xs: unknown[], i: number): string { const x = xs[i]; return typeof x }
export function array(xs: unknown[], i: number): number { const x = xs[i]; if (Array.isArray(x)) return x.length; return -1 }
export function negated(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x !== "string") return -1; return x.length }
export function both(xs: unknown[], i: number): boolean { const x = xs[i]; return typeof x === "string" && x.length > 1 }
export function ternary(xs: unknown[], i: number): number { const x = xs[i]; return typeof x === "number" ? x : -1 }
export function kinds(xs: unknown[], i: number): string { const x = xs[i]; if (typeof x === "string") return x; if (typeof x === "number") return "n"; if (typeof x === "boolean") return x ? "t" : "f"; if (x === null) return "null"; if (x === undefined) return "undefined"; return "object" }
export function whole(xs: unknown[], i: number): unknown { const x = xs[i]; return x }
export function annotated(xs: unknown[], i: number): number { const x: unknown = xs[i]; if (typeof x === "string") return x.length; return -1 }
function lengthOf(v: unknown): number { return typeof v === "string" ? v.length : -1 }
export function argument(xs: unknown[], i: number): number { const x = xs[i]; return lengthOf(x) }
export function first(xs: unknown[]): number { const [a] = xs; if (typeof a === "string") return a.length; return -1 }
export function pattern(xs: unknown[]): string { const [a, b] = xs; if (typeof a === "string" && typeof b === "string") return a + b; if (a === null) return "null"; if (b === undefined) return "undefined"; return "other" }
export function readonly(xs: readonly unknown[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
export function closure(xs: unknown[], i: number, ys: string[]): string[] { const x = xs[i]; if (typeof x !== "string") return []; return ys.map((y) => y + x) }
export function loop(xs: unknown[]): number { let n = 0; for (let i = 0; i < 4; i++) { const x = xs[i]; if (typeof x === "string") n += x.length; else if (x === undefined) n += 100 } return n }
export function direct(xs: unknown[], i: number): unknown { return xs[i] }
export function directArgument(xs: unknown[], i: number): number { return lengthOf(xs[i]) }
export function literal(xs: unknown[]): number { if (typeof xs[0] === "string") return xs[0].length; return -1 }
export function literalName(xs: unknown[]): number { if (typeof xs[0] === "string") { const x = xs[0]; return x.length } return -1 }
export function literalNull(xs: unknown[]): null | string { if (xs[1] === null) { const x = xs[1]; return x } return "other" }
export function includes(xs: unknown[], i: number, ys: unknown[]): boolean { const x = xs[i]; return ys.includes(x) }
export function fallible(xs: unknown[], i: number): number { const x = xs[i + 1]; if (typeof x === "number") return x + 1; return -1 }
export function aliased(xs: Any[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
type Any = unknown
export interface Holder { readonly items: unknown[] }
export function held(h: Holder, i: number): number { const x = h.items[i]; if (typeof x === "string") return x.length; return -1 }
export function letName(xs: unknown[], i: number): number { let x = xs[i]; if (typeof x === "string") return x.length; return -1 }
export function inner(xss: unknown[][], i: number): number { const xs = xss[i]; if (xs === undefined) return -2; const x = xs[0]; if (typeof x === "string") return x.length; return -1 }
export function parameterPattern(xss: unknown[][]): number[] { return xss.map(([a]) => (typeof a === "string" ? a.length : a === undefined ? -2 : -1)) }
export function eitherNil(xs: unknown[], i: number): number { const x = xs[i]; if (x === null || x === undefined) return -1; return typeof x === "string" ? x.length : 0 }
export function lambda(xs: unknown[], i: number): string { const x = xs[i]; const f = (): string => (typeof x === "string" ? x : "d"); return f() }
export function directString(xs: unknown[], i: number): number { return typeof xs[i] === "string" ? xs[i].length : -1 }
export function directNumbers(xs: unknown[]): number { return typeof xs[0] === "number" && typeof xs[1] === "number" ? xs[0] + xs[1] : -1 }
export function directUndef(xs: unknown[]): undefined | number { if (xs[0] === undefined) return xs[0]; return 1 }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
export function property(v: unknown, k: string): number { if (!isObject(v)) return -2; const x = v[k]; if (typeof x === "string") return x.length; return x === undefined ? 0 : -1 }
export function directProperty(v: unknown, k: string): number { if (!isObject(v)) return -2; if (typeof v[k] === "string") return v[k].length; return -1 }

// Tested again where the checker left a type that is no kind of the carrier (`{} | null`): the test reads the carrier (T-P6-175).
export function undefThenTag(xs: unknown[], i: number): string { return xs[i] === undefined ? "undefined" : typeof xs[i] }

// Bound to a name at such a type (`string | null`), tested and never used at it: the name is the carrier (T-P6-198). Read from an
// option of the element, it answered "string" for `null`.
export function nameOfKinds(xs: unknown[], i: number): string { if (xs[i] === null || typeof xs[i] === "string") { const x = xs[i]; return x === null ? "null" : "string" } return "other" }
// Used at that type: refused.
export function refusedName(xs: unknown[], i: number): string { if (xs[i] === null || typeof xs[i] === "string") { const x = xs[i]; return x ?? "null" } return "other" }
