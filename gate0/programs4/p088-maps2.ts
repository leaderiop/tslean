export function fromPairs(xs: readonly (readonly [string, number])[]): readonly (readonly [string, number])[] { const m = new Map(xs); return [...m] }
export function numKeys(xs: readonly number[]): number { const s = new Set(xs); return s.size }
export function hasNaN(xs: readonly number[]): boolean { return new Set(xs).has(NaN) }
export function zero(xs: readonly number[]): string { let r = ""; for (const x of new Set(xs)) r += Object.is(x, -0) ? "n" : "p"; return r }
export function objSet(xs: readonly { readonly a: number }[]): number { return new Set(xs).size }
export function twoObj(): number { const o = { a: 1 }; return new Set([o, o, { a: 1 }]).size }
export function getU(m: ReadonlyMap<string, number | undefined>, k: string): string { return `${m.get(k) === undefined}${m.has(k)}` }
export function groupN(xs: readonly number[]): readonly (readonly [number, number])[] { const m = new Map<number, number>(); for (const x of xs) { const c = m.get(x); m.set(x, c === undefined ? 1 : c + 1) } return [...m] }
export function del(xs: readonly number[], x: number): readonly number[] { const s = new Set(xs); s.delete(x); return [...s] }
export function clr(xs: readonly number[]): number { const s = new Set(xs); s.clear(); s.add(1); return s.size }
export function upd(k: string): string { const m = new Map<string, number>([["a", 1], ["b", 2]]); m.set(k, 9); m.delete("b"); m.set("b", 3); return [...m.keys()].join("") + [...m.values()].join("") }
export function each(m: ReadonlyMap<string, number>): string { let s = ""; for (const k of m.keys()) s += k; for (const v of m.values()) s += v; return s }
export function copy(m: ReadonlyMap<string, number>, k: string): number { const c = new Map(m); c.set(k, 1); return c.size - m.size }
export function grow(): number { const s = new Set([1]); let n = 0; for (const x of s) { if (x < 5) s.add(x + 1); n++ } return n }
