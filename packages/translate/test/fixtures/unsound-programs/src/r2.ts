// library results whose declared type lies, no `any` in the source
import { tick } from "./lib.ts"
export function r22a(): string { const xs: number[] = Array.from({ length: 2 }); let r = "none"; for (const x of xs) r = typeof x; return r }
export function r22b(): number { const xs: number[] = Array.from({ length: 2 }); let r = 0; for (const x of xs) if (typeof x !== "number") r = r + 1; return r }
export function r22c(): number { const xs: string[] = Array.from({ length: 2 }); let r = 0; for (const x of xs) r = r + x.length; return r }
export function r22d(n: number): string { const xs: number[] = Array.from({ length: n }); const x = xs[0]; return x === undefined ? "none" : typeof x }
export function r22dD(): string { return r22d(2) }
export function r22e(): string { const xs = Array.from<number>({ length: 2 }); let r = "none"; for (const x of xs) r = typeof x; return r }
export function r22f(): string { const xs = Array<number>(2); let r = "none"; for (const x of xs) r = typeof x; return r }
export async function r22g(): Promise<string> { const xs: number[] = Array.from({ length: 2 }); await tick(); let r = "none"; for (const x of xs) r = typeof x; return r }
export function r22m(): string { return "b".replace(/(a)|b/, (_m, g: string) => typeof g) }
export function r22m2(): string { return "b".replace(/(a)|b/, (_m: string, g: string): string => (g === "a" ? "A" : typeof g)) }
export function r22rx(): string { const m = /(a)|b/.exec("b"); return m === null ? "no" : typeof m[1] }
export function r22rx2(): string { const m = "b".match(/(a)|b/); return m === null ? "no" : typeof m[1] }
export function r22rx3(): boolean { const m = "b".match(/(a)|b/); return m === null ? false : m[1] === undefined }
export function r22fe(): boolean { const o: { [k: string]: number } = Object.fromEntries([["a", 1]]); return o["b"] === undefined }
export function r22it(): string { const it = [1].values(); it.next(); const r = it.next(); return typeof r.value }
export function r22as(): number { const b = { w: 2, v: 9 }; const c: { readonly w: number } = b; const o = Object.assign({ v: 1 }, c); return o.v }
export function r22as2(c: { readonly w: number }): boolean { const o = Object.assign({ v: 1 }, c); return o.v === 1 }
export function r22as2D(): boolean { const b = { w: 2, v: 9 }; return r22as2(b) }
export function r22as3(): string { const b = { w: 2, v: "s" }; const c: { readonly w: number } = b; const o = Object.assign({ v: 1 }, c); return typeof o.v }
export function r22cc(): number { const xs: number[] = []; const ys = xs.concat([1], 2); return ys.length }
export function r22fl(xs: readonly (number | undefined)[]): number { return xs.filter((x): x is number => true).length }
export function r22flD(): number { return r22fl([1, undefined]) }
export function r22fb(xs: readonly (number | undefined)[]): number { return (xs.filter(Boolean) as number[]).length }
export function r22fbD(): number { return r22fb([1, undefined]) }
export function r22ev(xs: readonly (string | number)[]): string { if (xs.every((x): x is number => typeof x === "string")) { let r = "none"; for (const x of xs) r = typeof x; return r } return "no" }
export function r22evD(): string { return r22ev(["a"]) }
export function r22fd(xs: readonly (string | number)[]): string { const x = xs.find((y): y is number => typeof y === "string"); return typeof x }
export function r22fdD(): string { return r22fd(["a"]) }
export function r22ss(): string { const s = new Set([1, 2]); let r = ""; for (const x of s) { r += String(x); if (x < 4) s.add(x + 2) } return r }
export function r22ps(): number { const xs = [1]; let n = 0; for (const x of xs) { n++; if (x < 3) xs.push(x + 1) } return n }
export function r22h(): boolean { const xs: { readonly a: number }[] = Array.from({ length: 1 }); let r = true; for (const x of xs) r = typeof x === "object"; return r }
