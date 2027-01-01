// an iterator is used up by reading it
export function twice(xs: readonly number[]): number { const it = xs.values(); return [...it].length - [...it].length }
export function twiceM(m: ReadonlyMap<string, number>): number { const it = m.keys(); const a = Array.from(it).length; return a - Array.from(it).length }
export function next2(xs: readonly number[]): boolean { const it = xs.values(); return it.next().value === it.next().value }
export function forTwo(xs: readonly number[]): number { const it = xs.values(); let n = 0; for (const _ of it) n++; for (const _ of it) n--; return n }
export function dateFn(): boolean { return Date() === Date() }
export function mapFrom(xs: readonly (readonly [string, number])[]): number { const it = xs.values(); return new Map(it).size - new Map(it).size }
export function joined(xs: readonly number[]): string { return Array.from(xs.entries()).map(([i, x]) => `${i}${x}`).join() }
export function keysA(m: ReadonlyMap<string, number>): number { return Array.from(m.keys()).length }
export function setA(m: ReadonlySet<string>): number { let n = 0; for (const v of m.values()) n += v.length; return n }
export function each(xs: readonly number[]): number { let s = 0; for (const [i, x] of xs.entries()) s += i * x; return s }
export function maxA(xs: readonly number[]): number { return Math.max(...xs) }
export function grp(xs: readonly number[]): number { return Map.groupBy(xs, (x) => x > 0).size }
export function locale(a: string, b: string): number { return a.localeCompare(b) }
export function min0(): string { return `${Math.max()} ${Math.min()}` }
export function hyp(a: number, b: number): number { return Math.hypot(a, b) }
