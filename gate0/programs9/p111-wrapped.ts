// functions and bigints that cannot cross to the oracle, asked from inside
const make = (n: number): ((x: number) => number) => { const k = n * 2; return (x) => x + k }
export function makeW(n: number, x: number): number { const f = make(n); return f(x) }
const curry = (a: number): ((b: number) => (c: number) => number) => (b) => (c) => a * 100 + b * 10 + c
export function curryW(a: number, b: number, c: number): number { const f = curry(a); const g = f(b); return g(c) }
interface N { readonly v: number; readonly next?: N; readonly name?: string | null; readonly l?: readonly number[] }
export function deep(n: N): number | undefined { return n.next?.next?.v }
export function nm(n: N): string { return n.name ?? "none" }
export function nmK(n: N): string { return n.name === null ? "null" : n.name === undefined ? "undef" : "str" }
export function len(n: N): number { return n.l?.length ?? 0 }
export function idx(n: N, i: number): number | undefined { return n.l?.[i] }
export function low(n: N): string | undefined { return n.name?.trim() }
export function chain(n: N): boolean { return n.name?.trim().includes("a") ?? false }
export function eq(n: N): boolean { return n.next?.v === undefined }
export function depth(n: N): number { let k = 0; let c: N | undefined = n; while (c !== undefined && k < 50) { k++; c = c.next } return k }
export function sum(n: N | undefined): number { return n === undefined ? 0 : n.v + sum(n.next) }
export function truth(n: N): string { return n.name ? "t" : "f" }
interface Ops { readonly go: (x: number) => number; readonly tag: string }
const ops = (k: number): Ops => ({ go: (x) => x * k, tag: `t${k}` })
export function opsW(k: number, x: number): string { const o = ops(k); const g = o.go; return `${g(x)}${o.tag}` }
export function callOpt(b: boolean, x: number): number { const g = (y: number): number => y + 1; const f = b ? g : undefined; return f?.(x) ?? -1 }
export function fnList(x: number): string { const fs = [(y: number): number => y + 1, (y: number): number => y * 2]; let s = ""; for (const f of fs) s += `${f(x)},`; return s }
export function fnArg(x: number): number { const tw = (f: (y: number) => number): number => f(f(x)); return tw((y) => y * 3) }
const big = (b: bigint): string => `${b}`
export function bigs(): string { return `${big(1n)}|${big(-0n)}|${big(123456789012345678901234567890n)}|${big(-5n)}` }
export function bigCmp(): string { const a = 10n; const b = 9n; const c = -1n; return `${a < b}${a > c}${a === 10n}${b !== 9n}${a >= 10n}` }
export function bigHex(): string { const a = 255n; return a.toString(16) }
export function bigTyp(): string { const a = 1n; return typeof a + (a ? "t" : "f") + (a - a ? "t" : "f") }
export function bigMix(): string { const a: number | bigint = 1n; return typeof a }
export function bigEq(b: boolean): boolean { const a = b ? 1n : 2n; return a === 1n }
