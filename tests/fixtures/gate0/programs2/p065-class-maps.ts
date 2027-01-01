// a subclass of a built-in collection where the built-in one is asked
export function get(m: Map<string, number>, k: string): number | undefined { return m.get(k) }
export function missing(m: ReadonlyMap<string, number>): boolean { return m.get("no such key") === undefined || m.has("no such key") }
export function size(m: ReadonlySet<string>): number { let n = 0; for (const _ of m) n++; return n - m.size }
export function inc(xs: readonly number[]): boolean { return xs.includes(1) === xs.some((x) => x === 1) }
export function len(xs: readonly number[]): number { let n = 0; for (const _ of xs) n++; return n - xs.length }
export function text(e: Error): string { return e.message }
