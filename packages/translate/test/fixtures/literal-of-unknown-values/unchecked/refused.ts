// T-P6-218, with `noUncheckedIndexedAccess` off: a list is taken for one of `unknown` values where it stands, not for an `unknown` value,
// so an element that may be absent is no list there. Nor does a value land at the place of what only reads it.

function list(p: readonly unknown[]): string { return `${p.length}` }
export function arm(b: boolean, xss: readonly (readonly unknown[])[]): string { return list(b ? xss[0] : []) }
export function armOfTexts(b: boolean, sss: readonly (readonly string[])[]): string { return list(b ? sss[0] : []) }
function show(v: unknown): string { return typeof v }
// A condition is read by its truthiness, and a spread copies the properties of its value.
export function condition(b: boolean, ss: readonly string[]): string { return show((b ? ss[0] : "") ? 1 : 2) }
export function spreadValue(rs: readonly Record<string, unknown>[]): string { return show({ ...rs[0], n: 1 }) }
// The list keeps the type the checker gives it from the element.
export function held(ss: readonly string[]): string { const o = [...[ss[0]]] satisfies readonly unknown[]; let t = ""; for (const x of o) t = `${t}${x.length}`; return t }
export function conditionOfList(b: boolean, ss: readonly string[]): string { return list((b ? [ss[0]] : undefined) ? [1] : [2]) }
