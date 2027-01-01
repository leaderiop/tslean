// functions that keep values
export function make(n: number): (x: number) => number { const k = n * 2; return (x) => x + k }
export function use(): number { const f = make(3); const g = make(4); return f(1) * 100 + g(1) }
export function curry(a: number): (b: number) => (c: number) => number { return (b) => (c) => a * 100 + b * 10 + c }
export function runCurry(): number { return curry(1)(2)(3) }
export function pick(b: boolean): number { const f = b ? (x: number) => x + 1 : (x: number) => x * 10; return f(5) }
export function capt(xs: readonly number[]): readonly number[] { const n = xs.length; return xs.map((x) => x + n) }
export function nested(xs: readonly number[]): readonly number[] { return xs.map((x) => xs.filter((y) => y > x).length) }
export function shadow(x: number): number { const f = (x: number): number => { const y = x + 1; return y }; return f(x) + x }
export function rec(n: number): number { const go = (k: number, acc: number): number => (k <= 0 || k > 50 ? acc : go(k - 1, acc + k)); return go(n, 0) }
export function lateConst(): number { const f = (): number => k; const k = 5; return f() }
export function early(): number { const f = (): number => k2; const k2 = 5; try { const r = f(); return r } catch { return -1 } }
export function fold(xs: readonly number[]): number { return xs.reduce((a, x, i) => a + x * i, 0) }
export function sumFilter(xs: readonly number[]): number { return xs.filter((x) => x > 0).map((x) => x * 2).reduce((a, b) => a + b, 0) }
export function find(xs: readonly number[], n: number): string { const r = xs.find((x) => x > n); return r === undefined ? "none" : `${r}` }
export function everyE(xs: readonly number[]): string { return `${xs.every((x) => x > 0)}${xs.some((x) => x > 0)}` }
