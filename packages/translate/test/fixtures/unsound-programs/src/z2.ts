import { tick } from "./lib.ts"
interface C { v: number }
const inc = async (o: C): Promise<number> => { const a = o.v; await tick(); return o.v - a }
export async function y1(): Promise<number> { const o: C = { v: 1 }; const [a, b] = await Promise.all([inc(o), inc(o)]); return a + b }
export async function y2(xs: readonly number[]): Promise<number> { const out: number[] = []; await Promise.all(xs.map(async (x) => { out.push(x) })); return out.length }
export async function y3(o: C, w: () => Promise<number>): Promise<number> { const a = o.v; await w(); return o.v - a }
export async function y3D(): Promise<number> { const o: C = { v: 1 }; return await y3(o, async () => { o.v = 5; return 0 }) }
export async function y4(o: C, w: () => number): Promise<number> { const a = o.v; w(); return o.v - a }
export async function y5(o: { readonly v: number | undefined }): Promise<number> { if (o.v !== undefined) { await tick(); return o.v } return 0 }
export async function y6(xs: number[]): Promise<number> { const a = xs.length; await tick(); return xs.length - a }
export async function y7(m: Map<string, number>): Promise<number> { const a = m.size; await tick(); return m.size - a }
export async function y8(s: Set<number>): Promise<boolean> { const a = s.has(1); await tick(); return s.has(1) === a }
export async function y9(o: C): Promise<number> { const a = { ...o }; await tick(); return a.v }
export async function y10(o: C): Promise<boolean> { const before = o; await tick(); return before.v === o.v }
export async function y11(xs: C[]): Promise<number> { let t = 0; for (const x of xs) { const a = x.v; await tick(); t += x.v - a } return t }
export const y12 = async (o: C): Promise<number> => { const a = o.v; await tick(); return o.v - a }
