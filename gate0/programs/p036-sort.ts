interface R { readonly k: number; readonly id: string }
export function stable(rs: readonly R[]): string { return [...rs].sort((a, b) => a.k - b.k).map((r) => r.id).join("") }
export function desc(rs: readonly R[]): string { return rs.toSorted((a, b) => b.k - a.k).map((r) => r.id).join("") }
export function byBool(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => (a > b ? 1 : 0)) }
export function byNeg(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => (a < b ? -1 : 0)) }
export function undef(xs: readonly (number | undefined)[]): string { return [...xs].sort((a, b) => (b ?? 0) - (a ?? 0)).map(String).join() }
export function dflt(xs: readonly (string | undefined)[]): string { return [...xs].sort().map(String).join() }
export function nan(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => a - b) }
export function dedupe(xs: readonly string[]): readonly string[] { return [...new Set(xs)].sort() }
export function bools(xs: readonly boolean[]): readonly boolean[] { return [...xs].sort() }
export function inPlace(): string { const a = ["b", "a"]; const b = a.sort(); return `${a.join()} ${b.join()}` }
