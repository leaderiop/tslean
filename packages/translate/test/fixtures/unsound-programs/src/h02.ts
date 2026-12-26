import { asA, typeofA, tick, type N } from "./lib.ts"
export function h02a(): string { const o: object = {}; const p = o as { a: number }; return typeof p.a }
export function h02a2(): number { const o: unknown = {}; const p = o as N; return p.a }
export function h02a3(): number { const o = {} as N; return o.a }
export function h02p(o: object): number { return (o as N).a }
export function h02pD(): number { return h02p({}) }
export function h02q(o: { readonly b: number } | N): number { return (o as N).a }
export function h02qD(): number { return h02q({ b: 5 }) }
export function h02q2(o: { readonly b: number } | N): string { return typeof (o as N).a }
export function h02q2D(): string { return h02q2({ b: 5 }) }
export function h02m(): string { return typeofA(asA({})) }
export function h02l(xs: readonly (string | number)[]): number { let t = 0; for (const x of xs) t += x as number; return t }
export function h02lD(): number { return h02l(["s"]) }
export function h02l2(xs: readonly (string | number)[]): readonly number[] { return xs as readonly number[] }
export function h02l2D(): number { const ys = h02l2(["s", "t"]); return ys.length }
export function h02l3D(): string { const ys = h02l2(["s"]); let r = "none"; for (const y of ys) r = typeof y; return r }
export function h02g<T>(x: unknown): T { return x as T }
export function h02gD(): string { return typeof h02g<number>("s") }
export function h02g2(): string { const f = (x: string | number): string => typeof (x as number); return f("s") }
export async function h02w(o: { readonly b: number } | N): Promise<number> { await tick(); return (o as N).a }
export async function h02wD(): Promise<number> { return await h02w({ b: 5 }) }
export function h02s(x: string | number): string { return typeof (x as number) }
export function h02sD(): string { return h02s("s") }
export function h02s2(x: string | number): number { return x as number }
export function h02s2D(): number { return h02s2("s") }
export function h02lit(t: string): boolean { const k = t as "A"; return k === "A" }
export function h02litD(): boolean { return h02lit("Q") }
export function h02sw(t: string): number { const k = t as "A" | "B"; switch (k) { case "A": return 1; case "B": return 2 } }
export function h02swD(): number { return h02sw("Q") }
export function h02tern(t: string): number { const k = t as "A" | "B"; return k === "A" ? 1 : k === "B" ? 2 : 3 }
export function h02ternD(): number { return h02tern("Q") }
