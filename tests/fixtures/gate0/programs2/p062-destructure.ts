// a pattern over a text goes by code point, an index by unit
export function two(s: string): string { const [a, b] = s; return `${a}|${b}` }
export function idx(s: string): string { return `${s[0]}|${s[1]}` }
export function dflt(s: string): string { const [a = "none", b = "none"] = s; return `${a}|${b}` }
export function list(xs: readonly (number | undefined)[]): string { const [a = 5, b] = xs; return `${a}|${b}` }
export function skip(xs: readonly string[]): string { const [, , c] = xs; return `${c}` }
export function nest(o: { readonly a: { readonly b?: number | undefined } }): number { const { a: { b = 3 } } = o; return b }
export function rename({ a: x, b: y = x }: { readonly a: string; readonly b?: string }): string { return x + y }
export function tuple(t: readonly [string, number]): string { const [s, n] = t; return s + n }
export function pairs(m: ReadonlyMap<string, number>): string { let s = ""; for (const e of m) { const [k, v] = e; s += `${k}${v}` } return s }
