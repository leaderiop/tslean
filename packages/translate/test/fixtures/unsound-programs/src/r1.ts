// classes and structural typing, local classes
import { tick } from "./lib.ts"
class S { readonly v: number; constructor(v: number) { this.v = v } }
class M { readonly x: number; constructor(x: number) { this.x = x } m(): number { return this.x } }
class M2 { readonly x: number; constructor(x: number) { this.x = x } m(): number { return this.x + 100 } }
class G { readonly x: number; constructor(x: number) { this.x = x } get g(): number { return this.x + 1 } }
export function r20p(f: S): boolean { return f instanceof S }
export function r20pD(): boolean { return r20p({ v: 1 }) }
export function r20a(): boolean { const f: S = { v: 1 }; return f instanceof S }
export function r20n(): boolean { return new S(1) instanceof S }
export function r20lD(): number { const fs: readonly S[] = [{ v: 1 }, new S(2)]; let n = 0; for (const f of fs) if (f instanceof S) n++; return n }
export function r20mp(f: M): number { return f.m() }
export function r20mpD(): number { return r20mp({ x: 1, m: () => 99 }) }
export function r20m2D(): number { return r20mp(new M2(1)) }
export function r20m3(): number { const f: M = new M2(1); return f.m() }
export function r20m4(): number { const f: M = { x: 1, m: () => 99 }; return f.m() }
export function r20m5(): number { const fs: readonly M[] = [new M(1), new M2(1)]; let t = 0; for (const f of fs) t += f.m(); return t }
export async function r20m6(f: M): Promise<number> { await tick(); return f.m() }
export async function r20m6D(): Promise<number> { return await r20m6(new M2(1)) }
interface HasM { m(): number }
export function r20i(f: HasM): number { return f.m() }
export function r20iD(): number { return r20i(new M(3)) }
export function r20gp(f: G): number { return f.g }
export function r20gpD(): number { return r20gp({ x: 1, g: 50 }) }
export function r18a(): number { const c = { ...new M(4) } as M; return c.m() }
export function r18b(): number { const c = { ...new M(4) }; return c.x }
export function r18k(): number { return Object.keys(new M(4)).length }
export function r18g(): string { const c = { ...new G(4) } as G; return typeof c.g }
export function r18s(): string { return JSON.stringify(new M(4)) }
