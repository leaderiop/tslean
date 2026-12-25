// T-P6-171: sets whose elements, and maps whose keys, are one literal: read by a spread, by `for…of` and after an
// update. Beside them the collections whose key type names its kind itself (`fixed…`).
type One = 1

export function spreadNum(s: ReadonlySet<1>): number { const xs = [...s]; return xs.length }
export function spreadNegative(s: ReadonlySet<-1>): readonly number[] { return [...s] }
export function spreadTrue(s: ReadonlySet<true>): number { const xs = [...s]; return xs.length }
export function spreadFalse(s: ReadonlySet<false>): readonly boolean[] { return [...s] }
export function spreadStr(s: ReadonlySet<"a">): readonly string[] { return [...s] }
export function spreadMutable(s: Set<1>): readonly number[] { return [0, ...s, 2] }
export function spreadAlias(s: ReadonlySet<One>): readonly number[] { return [...s] }
export function loopNum(s: ReadonlySet<3>): number { let n = 0; for (const x of s) n += x; return n }
export function loopTrue(s: ReadonlySet<true>): boolean { let b = false; for (const x of s) b = x; return b }
export function mapNum(m: ReadonlyMap<1, number>): number { let n = 0; for (const x of m) n++; return n }
export function mapNumEntries(m: ReadonlyMap<3, number>): number { let n = 0; for (const e of m) n += e[0] * e[1]; return n }
export function mapTrue(m: ReadonlyMap<true, number>): number { let n = 0; for (const e of m) { if (e[0]) n += e[1] } return n }
export function mapStr(m: ReadonlyMap<"a", number>): string { let t = ""; for (const e of m) { if (e[1] > 1) t += e[0] } return t }

export function builtFromNums(xs: readonly 1[]): readonly number[] { const s = new Set<1>(xs); return [...s] }
export function builtFromTrues(xs: readonly true[]): readonly boolean[] { const s = new Set<true>(xs); return [...s] }
export function addNum(add: boolean): readonly number[] { const s = new Set<1>(); if (add) { s.add(1); s.add(1) } return [...s] }
export function addTrue(add: boolean): readonly boolean[] { const s = new Set<true>(); if (add) { s.add(true); s.add(true) } return [...s] }
export function deleteNum(xs: readonly 1[]): readonly number[] { const s = new Set<1>(xs); s.delete(1); return [...s] }
export function mapSetNum(v: number): number { const m = new Map<2, number>(); m.set(2, v); m.set(2, v + 1); let n = 0; for (const e of m) n += e[0] * e[1]; return n }
export function mapSetTrue(v: number): number { const m = new Map<true, number>(); m.set(true, v); let n = 0; for (const e of m) { if (e[0]) n += e[1] } return n }

export function fixedNums(s: ReadonlySet<1 | 2>): readonly number[] { return [...s] }
export function fixedBools(s: ReadonlySet<boolean>): readonly boolean[] { return [...s] }
export function fixedStrs(s: ReadonlySet<"a" | "b">): readonly string[] { return [...s] }
export function fixedMap(m: ReadonlyMap<1 | 2, number>): number { let n = 0; for (const e of m) n += e[0] * e[1]; return n }
