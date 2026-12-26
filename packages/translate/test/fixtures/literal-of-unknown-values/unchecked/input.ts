// T-P6-218, with `noUncheckedIndexedAccess` off: an element that is not there is `undefined` in the literal that holds it.

function leaf(v: unknown): string { return v === undefined ? "undefined" : typeof v === "string" ? v : typeof v }
function list(p: readonly unknown[]): string { let out = ""; for (const x of p) out = `${out}${leaf(x)};`; return out }
function values(v: unknown): string { if (typeof v !== "object" || v === null) return "none"; return Array.isArray(v) ? list(v) : list(Object.values(v)) }
function rest(...p: readonly unknown[]): string { return list(p) }
export function elements(xs: readonly unknown[]): string { return values([xs[0], 1]) + values({ v: xs[0], l: [xs[1]] }) + list([xs[1]]) + rest(xs[0], xs[1]) }
export function elementsTested(xs: readonly unknown[]): string { return xs[0] !== null ? values([xs[0], 1]) + values({ v: xs[0] }) + rest(xs[0]) : "nil" }
export function texts(ss: readonly string[]): string { return values([ss[0], 1]) + values({ v: ss[0], w: ss[1] }) + list([ss[1], ...ss]) }
export function named(ss: readonly string[]): string { const x = ss[0]; return values({ x }) + values([x]) }
