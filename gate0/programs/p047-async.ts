// await and the order of things
const later = async (n: number): Promise<number> => n
export async function plain(n: number): Promise<number> { return (await later(n)) + 1 }
export async function order(): Promise<string> { const log: string[] = []; const f = async (s: string): Promise<void> => { log.push(s); await later(1); log.push(s + "2") }; const a = f("a"); const b = f("b"); await a; await b; return log.join() }
export async function seq(): Promise<string> { const log: string[] = []; const f = async (s: string): Promise<void> => { log.push(s); await later(1); log.push(s + "2") }; await f("a"); await f("b"); return log.join() }
export async function notAwaited(): Promise<string> { const log: string[] = []; const f = async (): Promise<void> => { await later(1); log.push("late") }; void f(); log.push("end"); return log.join() }
export async function caught(): Promise<string> { const f = async (): Promise<number> => { throw new Error("x") }; try { await f(); return "no" } catch (e) { return e instanceof Error ? e.message : "?" } }
export async function notCaught(): Promise<string> { const f = async (): Promise<number> => { throw new Error("x") }; const g = async (): Promise<number> => { try { return f() } catch { return 1 } }; try { await g(); return "inner" } catch { return "outer" } }
export async function all(xs: readonly number[]): Promise<readonly number[]> { return await Promise.all(xs.map((x) => later(x))) }
export async function shared(o: { n: number }): Promise<number> { const a = o.n; await later(0); return o.n - a }
export async function localState(): Promise<number> { let n = 0; const inc = async (): Promise<void> => { const k = n; await later(0); n = k + 1 }; await Promise.all([inc(), inc()]); return n }
export async function loop(xs: readonly number[]): Promise<number> { let s = 0; for (const x of xs) s += await later(x); return s }
export async function readBefore(): Promise<number> { let s = 1; const f = async (): Promise<number> => { s = 10; return 1 }; return s + (await f()) }
export async function awaitPlain(x: number): Promise<number> { return await x }
export async function fin(): Promise<string> { let s = ""; try { await later(1); s += "t" } finally { await later(1); s += "f" } return s }
