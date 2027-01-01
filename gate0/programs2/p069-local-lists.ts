// lists that a function owns
export function evens(xs: readonly number[]): readonly number[] { const out: number[] = []; for (const x of xs) { if (x % 2 === 0) out.push(x) } return out }
export function snapshot(): string { const a = [1]; const b = [...a]; a.push(2); return `${a.length}${b.length}` }
export function keep(): string { const a = [1]; const o = { l: [...a] }; a.push(2); return `${o.l.length}` }
export function popAll(xs: readonly number[]): string { const a = [...xs]; let s = ""; while (a.length > 0) { const x = a.pop(); s += `${x}` } return s }
export function shiftAll(xs: readonly number[]): string { const a = [...xs]; let s = ""; for (;;) { const x = a.shift(); if (x === undefined) break; s += `${x}` } return s }
export function unshift(xs: readonly number[]): readonly number[] { const a: number[] = []; for (const x of xs) a.unshift(x); return a }
export function idx(xs: readonly number[], i: number, v: number): readonly number[] { const a = [...xs]; a[i] = v; return a }
export function cut(xs: readonly number[], n: number): readonly number[] { const a = [...xs]; a.length = n; return a }
export function rev(xs: readonly number[]): readonly number[] { const a = [...xs]; a.reverse(); return a }
export function srt(xs: readonly number[]): readonly number[] { const a = [...xs]; a.sort((x, y) => y - x); return a }
export function lenRet(xs: readonly number[]): number { const a = [...xs]; const n = a.push(9, 8); return n }
export function mset(xs: readonly string[]): readonly (readonly [string, number])[] { const m = new Map<string, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m] }
export function mdel(xs: readonly string[], k: string): string { const s = new Set(xs); const r = s.delete(k); s.add(k); return `${r}${[...s].join("")}` }
export function sw(xs: readonly number[]): readonly number[] { const a = [...xs]; const t = a[0]; if (t !== undefined && a.length > 1) { a[0] = a[a.length - 1]!; a[a.length - 1] = t } return a }
export function inc(xs: readonly number[]): readonly number[] { const a = [...xs]; for (let i = 0; i < a.length; i++) a[i]! += 1; return a }
export function fill2(n: number): number { const a: number[] = []; for (let i = 0; i < n; i++) a.push(i); return a.length }
