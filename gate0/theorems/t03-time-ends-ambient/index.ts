import { next, pure, state, fresh, nextLater } from "counter"
export function twoRandom(): boolean { return Math.random() === Math.random() }
export function oneRandom(): boolean { const r = Math.random(); return r < 1 }
export function twoNow(): boolean { return Date.now() === Date.now() }
export function newDates(): number { return new Date().getTime() - new Date().getTime() }
export function twoNext(): boolean { return next() === next() }
export function diffNext(): number { return next() - next() }
export function purePkg(n: number): boolean { return pure(n) === pure(n) }
export function stateTwice(): number { const a = state.n; next(); return state.n - a }
export function freshTwice(): number { return fresh().n - fresh().n }
export function ticks(): number { return tick() - tick() }
export function level(): number { const a = LEVEL; tick(); return LEVEL - a }
export async function later(): Promise<number> { return (await nextLater()) - (await nextLater()) }
// it never ends
export function spin(n: number): number { let i = n; while (i === n) { i = n } return 5 }
export function spin2(): number { for (;;) { } }
export function rec(n: number): number { return rec(n) }
export function recNum(n: number): number { return n + 0 * recNum(n) }
export function mutA(n: number): boolean { return n === 0 ? true : mutB(n) }
export function mutB(n: number): boolean { return mutA(n) }
export function down(n: number): number { return n === 0 ? 0 : down(n - 1) }
// too long for Node
export function dbl(s: string): number { const t = s + s; return t.length }
export function grow(n: number): number { let s = "ab"; for (let i = 0; i < n; i++) s = s + s; return s.length }
// work that nobody reads
export function dead(n: number): number { const x = rec(n); return 1 }
export function deadThrow(s: string): number { const x = BigInt(s.length) / 0n; return 1 }
export function deadRange(n: number): number { const x = 1n ** BigInt(n); return 1 }
export function deadRepeat(s: string): number { const x = s.repeat(-1); return 1 }
export function deadFix(x: number): string { const y = x.toString(99); return "ok" }
export function deadCp(): string { const y = String.fromCodePoint(-1); return "ok" }
export function deadDate(): string { const y = new Date(NaN).toISOString(); return "ok" }
export function deadRegex(s: string): string { const y = new RegExp(s); return "ok" }
export function deadJson(s: string): string { const y: unknown = JSON.parse(s); return "ok" }
export function deadNorm(s: string): string { const y = s.normalize("bad"); return "ok" }
export function deadRed(xs: readonly number[]): string { const y = xs.reduce((a, b) => a + b); return "ok" }
