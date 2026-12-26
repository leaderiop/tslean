import { tick, type MV, type RV } from "./lib.ts"
export async function za(o: MV): Promise<number> { const a = o.v; await tick(); return o.v - a }
export async function zaD(): Promise<number> { const o: MV = { v: 1 }; const p = za(o); o.v = 5; return await p }
export async function zb(o: RV): Promise<number> { const a = o.v; await tick(); return o.v - a }
export async function zc(xs: readonly number[]): Promise<number> { const a = xs.length; await tick(); return xs.length - a }
export async function zd(m: ReadonlyMap<string, number>): Promise<boolean> { const a = m.has("k"); await tick(); return m.has("k") === a }
export async function ze(o: { readonly in: MV }): Promise<number> { const a = o.in.v; await tick(); return o.in.v - a }
export async function zf(o: MV): Promise<number> { o.v = 1; await tick(); return o.v }
export async function zg(f: () => number): Promise<number> { const a = f(); await tick(); return f() - a }
export async function zh(xs: MV[]): Promise<number> { let t = 0; for (const x of xs) { t += x.v; await tick() } return t }
export async function zi(o: MV): Promise<number> { await tick(); return o.v }
export async function zj(o: MV): Promise<number> { if (o.v === 1) { await tick(); return o.v } return 1 }
export class Box { v: number; constructor(v: number) { this.v = v } }
export async function zk(b: Box): Promise<number> { const a = b.v; await tick(); return b.v - a }
let cnt = 0
export async function zl(): Promise<number> { const a = cnt; await tick(); return cnt - a }
export function incr(): void { cnt = cnt + 1 }
const st: MV = { v: 0 }
export async function zm(): Promise<number> { const a = st.v; await tick(); return st.v - a }
export function setSt(n: number): void { st.v = n }
const ro: MV = { v: 0 }
export async function zn(): Promise<number> { const a = ro.v; await tick(); return ro.v - a }
export const leak = (): MV => ro
