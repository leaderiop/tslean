// what runs before and after an await
async function one(n: number): Promise<number> { return n + 1 }
async function fail(s: string): Promise<number> { throw new Error(s) }
export async function seq(a: number): Promise<number> { const x = await one(a); const y = await one(x); return x * 10 + y }
export async function caught(s: string): Promise<string> { try { await fail(s); return "no" } catch { return "c" } finally { await one(1) } }
export async function notAwaited(s: string): Promise<string> { try { const p = fail(s); await p; return "no" } catch { return "c" } }
export async function retNoAwait(s: string): Promise<number> { try { return fail(s) } catch { return -1 } }
export async function retAwait(s: string): Promise<number> { try { return await fail(s) } catch { return -1 } }
export async function loop(n: number): Promise<number> { let s = 0; for (let i = 0; i < n; i++) s += await one(i); return s }
export async function leftFirst(n: number): Promise<number> { let s = n; s += await one(s); return s }
export async function sumTwo(a: number, b: number): Promise<number> { return (await one(a)) * (await one(b)) }
export async function plain(n: number): Promise<number> { return (await n) + 1 }
export async function cond(b: boolean): Promise<string> { return b && (await one(1)) === 2 ? "y" : "n" }
