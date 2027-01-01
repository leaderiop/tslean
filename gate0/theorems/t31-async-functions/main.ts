// nothing here writes: what can an order that the model does not have change?
async function one(): Promise<number> { return 1 }
async function bad(n: number): Promise<number> { if (n > 0) throw new RangeError("bad"); return n }
async function worse(n: number): Promise<number> { if (n > 0) throw new TypeError("worse"); return n }
async function deep(n: number): Promise<number> { const x = await bad(n); return x + 1 }
export async function seq(n: number): Promise<number> { const a = await one(); const b = await bad(n); return a + b }
export async function allTwo(n: number): Promise<readonly [number, number]> { return await Promise.all([bad(n), worse(n)]) }
export async function first(n: number): Promise<string> { try { await Promise.all([worse(n), bad(n)]); return "none" } catch (e) { return e instanceof TypeError ? "worse" : "bad" } }
export async function deepAll(n: number): Promise<string> { try { await Promise.all([deep(n), worse(n)]); return "none" } catch (e) { return e instanceof TypeError ? "worse" : "bad" } }
export async function forgot(n: number): Promise<number> { void bad(n); return 1 }
export async function fin(n: number): Promise<number> { try { return await bad(n) } finally { await one() } }
export async function caught(n: number): Promise<number> { try { return await bad(n) } catch { return -1 } }
export async function notAwaited(n: number): Promise<number> { try { return bad(n) } catch { return -1 } }
export async function loop(n: number): Promise<number> { let s = 0; for (let i = 0; i < n; i++) s += await one(); return s }
export async function readBetween(o: { readonly v: number }): Promise<number> { const a = o.v; await one(); return o.v - a }
export async function clock(): Promise<number> { const a = Date.now(); await one(); return Date.now() - a }
export function sync(n: number): string { const p = bad(n); return typeof p }
