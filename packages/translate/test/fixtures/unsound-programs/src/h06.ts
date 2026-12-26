import { pushAny, tick } from "./lib.ts"
export function h06a(): string { const xs: string[] = ["a"]; const ys: (string | number)[] = xs; ys.push(1); return typeof xs[1] }
export function h06a2(): number { const xs: string[] = ["a"]; const ys: (string | number)[] = xs; ys.push(1); return xs.length }
export function h06p(xs: string[]): number { const ys: (string | number)[] = xs; ys.push(1); return xs.length }
export function h06pD(): number { return h06p(["a"]) }
export function h06m(): number { const xs: string[] = ["a"]; pushAny(xs); return xs.length }
export function h06r(xs: string[]): string { const ys: readonly (string | number)[] = xs; return typeof ys[0] }
export function h06rD(): string { return h06r(["a"]) }
export function h06r2(xs: string[]): string { const ys: readonly (string | number)[] = xs; xs.push("z"); return typeof ys[1] }
export function h06r2D(): string { return h06r2(["a"]) }
export function h06n(): number { const xss: string[][] = [["a"]]; const yss: (string | number)[][] = xss; yss[0]!.push(1); return xss[0]!.length }
export function h06c(): number { const xs: string[] = ["a"]; const o: { l: (string | number)[] } = { l: xs }; o.l.push(1); return xs.length }
export function h06k(): number { const xs: string[] = ["a"]; const ys: (string | number)[] = [...xs]; ys.push(1); return xs.length * 10 + ys.length }
export function h06map(): number { const m = new Map<string, number>(); const w: Map<string, number | string> = m; w.set("a", "s"); return m.size }
export async function h06w(): Promise<number> { const xs: string[] = ["a"]; const ys: (string | number)[] = xs; await tick(); ys.push(1); return xs.length }
