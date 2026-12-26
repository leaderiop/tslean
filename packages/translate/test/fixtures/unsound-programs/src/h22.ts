import { tick } from "./lib.ts"
export function h22a(): number { const xs: number[] = new Array(2); let c = 0; for (const x of xs) c += typeof x === "number" ? 1 : 0; return c }
export function h22a2(): number { const xs: number[] = new Array(2); return xs.length }
export function h22p(n: number): number { const xs = new Array<number>(n); let c = 0; for (const x of xs) c += typeof x === "number" ? 1 : 0; return c }
export function h22pD(): number { return h22p(2) }
export function h22f(): number { const xs: number[] = new Array<number>(2).fill(7); let c = 0; for (const x of xs) c += x; return c }
export function h22s(): string { const xs: number[] = [1]; xs[3] = 4; return typeof xs[1]! }
export function h22s2(): number { const xs: number[] = [1]; xs[3] = 4; return xs.length }
export function h22s3(xs: number[], i: number): number { const ys = [...xs]; ys[i] = 4; let c = 0; for (const y of ys) c += typeof y === "number" ? 1 : 0; return c }
export function h22s3D(): number { return h22s3([1], 3) }
export function h22len(): number { const xs: number[] = [1]; xs.length = 3; let c = 0; for (const x of xs) c += typeof x === "number" ? 1 : 0; return c }
export function h22fr(): string { const xs: number[] = Array.from({ length: 2 }); let r = "none"; for (const x of xs) r = typeof x; return r }
export function h22el(): number { const xs: (number | undefined)[] = [1, , 3]; return xs.length }
export function h22el2(): string { const xs = [1, , 3]; let r = ""; xs.forEach((x) => { r += typeof x }); return r }
export function h22d(): number { const xs: (number | undefined)[] = [1, undefined]; let c = 0; for (const x of xs) c += x === undefined ? 1 : 0; return c }
export async function h22w(): Promise<number> { const xs: number[] = new Array(2); await tick(); let c = 0; for (const x of xs) c += typeof x === "number" ? 1 : 0; return c }
