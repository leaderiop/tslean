import { takeAny, idNum, tick } from "./lib.ts"
export function h01a(): string { const x: any = "s"; const n: number = x; return typeof n }
export function h01a2(): number { const x: any = "s"; const n: number = x; return n }
export function h01a3(): boolean { const x: any = "s"; const n: number = x; return n === 0 }
export function h01p(x: any): number { const n: number = x; return n }
export function h01pD(): number { return h01p("s") }
export function h01m(): number { return takeAny("s") }
export function h01m2(): number { const x: any = "7"; return idNum(x) }
export function h01l(): string { const xs: any[] = ["s"]; const ns: number[] = xs; let r = "ok"; for (const n of ns) r = typeof n; return r }
export function h01u(x: unknown): number { return x as number }
export function h01uD(): number { return h01u("s") }
export async function h01w(): Promise<number> { const x: any = "s"; await tick(); const n: number = x; return n }
