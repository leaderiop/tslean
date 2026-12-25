// T-P6-202: names that stay refused: each is no `const` bound to an `unknown` element, or a list of other elements.

function isStrings(v: unknown): v is string[] { return Array.isArray(v) && v.every((e) => typeof e === "string") }
export function strings(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (isStrings(x)) return x.length } return -1 }
// A list of elements with no type in the model is no list of `unknown` values.
function isSymbols(v: unknown): v is symbol[] { return Array.isArray(v) }
export function symbols(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (isSymbols(x)) return x.length } return -1 }
// A `let` keeps the type it is declared at.
export function mutable(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { let x = xs[0]; if (Array.isArray(x)) return x.length; if (xs[1] !== null && xs[1] !== undefined) x = xs[1] } return -1 }
// A parameter and a call's result hold no `unknown` element.
export function parameter(x: {}): number { return Array.isArray(x) ? x.length : -1 }
function make(e: {}): {} { return e }
export function result(e: {}): number { const x = make(e); return Array.isArray(x) ? x.length : -1 }
export function elementOfOther(xs: {}[]): number { if (xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 }
export function rebound(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; const y = x; if (Array.isArray(y)) return y.length } return -1 }
