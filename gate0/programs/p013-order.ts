// order of texts
export function lt(a: string, b: string): string { return `${a < b} ${a <= b} ${a > b} ${a >= b} ${a === b}` }
export function cmp(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0 }
export function sorted(xs: readonly string[]): readonly string[] { return [...xs].sort(cmp) }
export function sorted2(xs: readonly string[]): readonly string[] { return [...xs].sort() }
export function loc(a: string, b: string): number { return a.localeCompare(b) }
export function max(xs: readonly string[]): string { let m = ""; for (const x of xs) if (x > m) m = x; return m }
export function nums(xs: readonly number[]): readonly number[] { return xs.toSorted() }
