// ordinary values at the edges, in the forms that the model accepts
export function sNaN(xs: readonly number[]): readonly number[] { return [...xs].sort(() => NaN) }
export function sHalf(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => (a - b) / 2) }
export function sInf(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => a < b ? -Infinity : Infinity) }
export function sNeg0(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => -0 * (a - b)) }
export function sCycle(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => ((a - b + 9) % 3) - 1) }
export function sText(xs: readonly string[]): readonly string[] { return [...xs].sort((a, b) => a < b ? -1 : a > b ? 1 : 0) }
export function sRec(xs: readonly { readonly k: number; readonly t: string }[]): readonly string[] { return [...xs].sort((a, b) => a.k - b.k).map((x) => x.t) }
export function mapOrder(ks: readonly string[], d: string): readonly string[] { const m = new Map<string, number>(); for (const k of ks) m.set(k, 1); m.delete(d); m.set("z", 1); m.set(d, 2); const out: string[] = []; for (const e of m) out.push(e[0]); return out }
export function setOrder(xs: readonly number[], d: number): readonly number[] { const s = new Set(xs); s.delete(d); s.add(d); return [...s] }
export function mapNum(xs: readonly number[]): readonly (readonly [number, number])[] { const m = new Map<number, number>(); for (const x of xs) m.set(x, x); return [...m] }
export function walk(xs: readonly number[]): number { const a = [...xs]; let n = 0; for (const x of a) { if (n < 20 && x > 0) a.push(x - 1); n++ } return n }
export function walkI(xs: readonly number[]): readonly number[] { const a = [...xs]; for (let i = 0; i < a.length && i < 20; i++) { const x = a[i]; if (x !== undefined && x > 1) a.push(x - 1) } return a }
export function walkPop(xs: readonly number[]): number { const a = [...xs]; let s = 0; for (let i = 0; i < a.length; i++) { s += a[i] ?? 0; a.pop() } return s * 10 + a.length }
export function finRet(n: number): string { let s = "a"; for (let i = 0; i < 3; i++) { try { if (i === n) return s + "r"; if (i === n + 1) continue; s += "b" } finally { s += "f" } s += "e" } return s }
export function dflt(a: number, b: number = a * 2, c: number = a + b): string { return `${a},${b},${c}` }
export function useD(a: number, b: number | undefined): string { return dflt(a, b) + ";" + dflt(a, undefined, b) }
export function negz(x: number): string { const y = 0 * x; return `${1 / y > 0}${y === 0}${[y].includes(0)}${[y].indexOf(0)}${new Map([[y, 1]]).get(0) ?? "-"}` }
export function rem(a: number, b: number): boolean { return 1 / (a % b) < 0 }
export function divs(a: number, b: number): string { const q = a / b; return `${q === Math.trunc(q)}${q > 0}${q < 1}${q === 1 / 2}` }
export function rnd(a: number): string { return `${Math.round(a / 2)},${Math.floor(a / 2)},${Math.ceil(a / 2)},${Math.trunc(a / 2)},${1 / Math.round(-a / 4)}` }
export function radix(s: string): string { return `${parseInt(s, 16)},${parseInt(s, 2)},${parseInt(s, 36)},${parseInt(s)},${parseInt(s, 0)},${parseInt(s, 1)}` }
export function cmpT(a: string, b: string): string { return `${a < b}${a <= b}${a > b}${a === b}` }
export function sumBig(a: number): boolean { return a + 1 === a }
export function mulBig(a: number, b: number): boolean { return a * b === b * a }
export function code(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.length * i) % 1000003; return h }
export function clos(n: number): readonly number[] { const mk = (k: number) => (x: number): number => x * k + n; const f = mk(2); const g = mk(3); return [1, 2].map(f).concat([1, 2].map(g)) }
export function lab(xss: readonly (readonly number[])[]): string { let s = ""; a: for (const xs of xss) { b: for (const x of xs) { switch (x) { case 0: continue a; case 1: continue b; case 2: break; case 3: break a; default: s += "d" } s += `${x}` } s += "|" } return s }
