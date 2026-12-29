import { mergeWide, tick } from "./lib.ts"
export function h27a(): string { const o = Object.assign({ v: 1 }, { v: "s" }); const n: number = o.v; return typeof n }
export function h27p(a: { v: number }, b: { v: string }): string { const o = Object.assign(a, b); return typeof (o.v as number) }
export function h27pD(): string { return h27p({ v: 1 }, { v: "s" }) }
export function h27n(a: { v: number }, b: { readonly w: number }): number { const o = Object.assign({}, a, b); return o.v + o.w }
export function h27nD(): number { const b = { w: 2, v: 9 }; return h27n({ v: 1 }, b) }
export function h27s(a: { readonly v: number }, b: { readonly w: number }): number { const o = { ...a, ...b }; return o.v + o.w }
export function h27sD(): number { const b = { w: 2, v: 9 }; return h27s({ v: 1 }, b) }
export function h27s2(): number { const b = { w: 2, v: 9 }; const c: { readonly w: number } = b; const o = { ...{ v: 1 }, ...c }; return o.v + o.w }
export function h27m(): number { const b = { v: 2, w: "s" }; const c: { readonly v: number } = b; const r = mergeWide({ v: 1 }, c); return r.w === undefined ? 0 : 1 }
export function h27g<A extends object, B extends object>(a: A, b: B): A & B { return { ...a, ...b } }
export function h27gD(): string { const r = h27g({ v: 1 }, { v: "s" }); const n: number = r.v; return typeof n }
export async function h27w(): Promise<string> { const o = Object.assign({ v: 1 }, { v: "s" }); await tick(); const n: number = o.v; return typeof n }
export function h27a2(): number { const o = Object.assign({ v: 1 }, { v: 2 }); return o.v }
export function h27same(): boolean { const o = Object.assign({ v: 1 }, { v: 2 }); const p = Object.assign({ v: 1 }, { v: 2 }); return o.v === p.v }
export function h27own(): number { const o: { readonly v: number; readonly w: number } = Object.freeze({ v: 3, w: 4 }); if (o.v < 0) throw "low"; return o.v * 10 + o.w }
