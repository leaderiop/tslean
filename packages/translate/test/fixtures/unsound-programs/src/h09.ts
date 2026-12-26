import { tick } from "./lib.ts"
interface A { readonly k: string }
interface D extends A { readonly bark: number }
interface H { f(x: A): number }
export function h09a(): string { const h: H = { f(x: D) { return x.bark } }; return typeof h.f({ k: "c" }) }
export function h09a2(): number { const h: H = { f(x: D) { return x.bark } }; return h.f({ k: "c" }) }
export function h09a3(): number { const h: H = { f: (x: D): number => x.bark }; return h.f({ k: "c" }) }
export function h09p(h: H): number { return h.f({ k: "c" }) }
export function h09pD(): number { return h09p({ f: (x: D) => x.bark }) }
export function h09pD2(): number { return h09p({ f(x: D) { return x.bark } }) }
interface G<T> { f(x: T): number }
export function h09g<T>(g: G<T>, x: T): number { return g.f(x) }
export function h09gD(): number { const gd: G<D> = { f: (x: D): number => x.bark }; const ga: G<A> = gd; return h09g<A>(ga, { k: "c" }) }
interface HN { f(x: string | number): string }
export function h09n(h: HN): string { return h.f("s") }
export function h09nD(): string { return h09n({ f: (x: number): string => typeof x }) }
export function h09nD2(): string { const h: HN = { f: (x: number): string => typeof x }; return h.f("s") }
export async function h09w(): Promise<number> { const h: H = { f: (x: D): number => x.bark }; await tick(); return h.f({ k: "c" }) }
export function h09cb(xs: readonly A[], f: { g(x: A): number }["g"]): number { let t = 0; for (const x of xs) t += f(x); return t }
export function h09cbD(): number { return h09cb([{ k: "c" }], (x: D): number => x.bark) }
