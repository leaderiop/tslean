import { tick } from "./lib.ts"
class S { readonly v: number; constructor(v: number) { this.v = v } }
class T { readonly v: number; readonly t: number; constructor(v: number) { this.v = v; this.t = 2 } }
export function h21k(x: S | T): string { if (x instanceof S) return "S"; return typeof x.t }
export function h21a(): string { return h21k({ v: 1 }) }
export function h21k2(x: S | T): number { if (x instanceof S) return -1; return x.t }
export function h21b(): number { return h21k2({ v: 1 }) }
export function h21c(): string { return h21k(new S(1)) + h21k(new T(1)) }
class U { readonly u: number; constructor(u: number) { this.u = u } }
export function h21j(x: S | U): string { return x instanceof S ? "S" : "U" }
export function h21jD(): string { return h21j({ v: 1 }) }
export function h21jD2(): string { return h21j(new S(1)) + h21j(new U(1)) }
export function h21l(xs: readonly (S | U)[]): number { let n = 0; for (const x of xs) if (x instanceof S) n++; return n }
export function h21lD(): number { return h21l([{ v: 1 }, new S(1)]) }
class V extends S { readonly w: number; constructor(w: number) { super(w); this.w = w } }
export function h21v(x: S): string { return x instanceof V ? "V" : "S" }
export function h21vD(): string { return h21v({ v: 1 }) + h21v(new V(1)) }
export async function h21w(x: S | U): Promise<string> { await tick(); return x instanceof S ? "S" : "U" }
export async function h21wD(): Promise<string> { return await h21w({ v: 1 }) }
