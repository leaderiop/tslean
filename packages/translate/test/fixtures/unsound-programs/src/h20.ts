import { S, isS, tick } from "./lib.ts"
export function h20a(): boolean { const f: S = { v: 1 }; return f instanceof S }
export function h20p(f: S): boolean { return f instanceof S }
export function h20pD(): boolean { return h20p({ v: 1 }) }
export function h20m(): boolean { return isS({ v: 1 }) }
export function h20l(fs: readonly S[]): number { let n = 0; for (const f of fs) if (f instanceof S) n++; return n }
export function h20lD(): number { return h20l([{ v: 1 }, new S(2)]) }
export function h20u(f: S | string): string { return f instanceof S ? "S" : typeof f }
export function h20uD(): string { return h20u({ v: 1 }) }
export function h20n(): boolean { return new S(1) instanceof S }
class S3 { readonly v: number; constructor(v: number) { this.v = v } }
export function h20t(): boolean { const f: S = new S3(1); return f instanceof S }
export function h20e(e: Error): boolean { return e instanceof TypeError }
export function h20eD(): boolean { return h20e({ name: "x", message: "y" }) }
export function h20e2(e: Error): boolean { return e instanceof Error }
export function h20e2D(): boolean { return h20e2({ name: "x", message: "y" }) }
export async function h20w(f: S): Promise<boolean> { await tick(); return f instanceof S }
export async function h20wD(): Promise<boolean> { return await h20w({ v: 1 }) }
