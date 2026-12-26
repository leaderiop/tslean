import { optB, narrowA, tick } from "./lib.ts"
interface AB { readonly a: number; readonly b: string }
interface A { readonly a: number }
interface AO { readonly a: number; readonly b?: number }
export function h11a(): string { const src: AB = { a: 1, b: "s" }; const mid: A = src; const o: AO = mid; return typeof o.b }
export function h11a2(): boolean { const src: AB = { a: 1, b: "s" }; const mid: A = src; const o: AO = mid; return o.b === undefined }
export function h11p(mid: A): boolean { const o: AO = mid; return o.b === undefined }
export function h11pD(): boolean { const src: AB = { a: 1, b: "s" }; return h11p(src) }
export function h11m(): boolean { const src: AB = { a: 1, b: "s" }; const mid: A = src; return optB(mid) === undefined }
export function h11m2(): boolean { const src: AB = { a: 1, b: "s" }; return narrowA(src).b === undefined }
export function h11m3(mid: A): boolean { return optB(mid) === undefined }
export function h11m3D(): boolean { const src: AB = { a: 1, b: "s" }; return h11m3(src) }
export function h11l(): boolean { const xs: readonly AB[] = [{ a: 1, b: "s" }]; const ys: readonly A[] = xs; const zs: readonly AO[] = ys; return zs[0]!.b === undefined }
export function h11sp(): boolean { const src: AB = { a: 1, b: "s" }; const mid: A = src; const o: AO = { ...mid }; return o.b === undefined }
export function h11sp2(mid: A): boolean { const base: AO = { a: 0, b: 4 }; const o: AO = { ...base, ...mid }; return o.b === 4 }
export function h11sp2D(): boolean { const src: AB = { a: 1, b: "s" }; return h11sp2(src) }
export function h11g<T extends A>(x: T): A { return x }
export function h11gD(): boolean { const o: AO = h11g<AB>({ a: 1, b: "s" }); return o.b === undefined }
export function h11c(): boolean { const f = (): AB => ({ a: 1, b: "s" }); const g: () => A = f; const h: () => AO = g; return h().b === undefined }
type T1 = { readonly t: "x"; readonly a: number } | { readonly t: "y"; readonly b: number }
export function h11u(x: { readonly t: "x"; readonly a: number }): boolean { const u: T1 = x; return u.t === "x" }
export async function h11w(mid: A): Promise<boolean> { await tick(); const o: AO = mid; return o.b === undefined }
export async function h11wD(): Promise<boolean> { const src: AB = { a: 1, b: "s" }; return await h11w(src) }
