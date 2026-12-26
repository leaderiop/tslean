import { tick } from "./lib.ts"
class C { readonly x: number = 1; m(): number { return 1 } }
class C2 { readonly x: number; constructor(x: number) { this.x = x } m(): number { return this.x } }
class C3 { get g(): number { return 1 } readonly y: number = 2 }
export function h18a(): string { const c = { ...new C() } as C; try { c.m(); return "ok" } catch (e) { return "threw" } }
export function h18a2(): number { const c = { ...new C2(4) } as C2; return c.m() }
export function h18p(k: C2): number { const c = { ...k } as C2; return c.m() }
export function h18pD(): number { return h18p(new C2(4)) }
export function h18b(): number { const c = { ...new C2(4) }; return c.x }
export function h18g(): string { const c = { ...new C3() } as C3; return typeof c.g }
export function h18g2(k: C3): string { const c: { readonly y: number; readonly g?: number } = { ...k }; return typeof c.g }
export function h18g2D(): string { return h18g2(new C3()) }
export function h18l(ks: readonly C2[]): number { let n = 0; for (const k of ks) n += ({ ...k } as C2).m(); return n }
export function h18lD(): number { return h18l([new C2(4)]) }
export async function h18w(): Promise<number> { const c = { ...new C2(4) } as C2; await tick(); return c.m() }
