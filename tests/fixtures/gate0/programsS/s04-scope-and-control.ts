/** ECMA-262 14.7.4, 14.12, 14.15, 14.2, 10.2.11: a new binding for each turn of a loop, `switch`, `finally`, `var`, and functions in a block. */
export function closuresOfLet(): string { const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) fs.push(() => i); return fs.map((f) => f()).join() }
export function closuresChange(): string { const fs: (() => number)[] = []; for (let i = 0; i < 4; i++) { fs.push(() => i); i++ } return fs.map((f) => f()).join() }
export function closureInUpdate(): string { const fs: (() => number)[] = []; for (let i = 0; i < 3; fs.push(() => i), i++); return fs.map((f) => f()).join() }
export function closureInInit(): string { let g = (): number => -1; for (let i = 0, f = (): number => i; i < 3; i++) g = f; return String(g()) }
export function closuresOfVar(): string { const fs: (() => number)[] = []; for (var i = 0; i < 3; i++) fs.push(() => i); return fs.map((f) => f()).join() }
export function varOutside(b: boolean): string { if (b) { var x: number | undefined = 1 } return String(x) }
export function whileClosures(): string { const fs: (() => number)[] = []; let n = 0; while (n < 3) { const k = n * 2; fs.push(() => k + n); n++ } return fs.map((f) => f()).join() }
export function switchFall(n: number): string { let t = ""; switch (n) { case 1: t += "1"; case 2: t += "2"; break; default: t += "d"; case 3: t += "3" } return t }
export function switchDefaultMiddle(n: number): string { const log: number[] = []; const f = (k: number): number => { log.push(k); return k }; let r = ""; switch (n) { case f(1): r = "a"; break; default: r = "d"; case f(2): r += "b"; break; case f(3): r = "c" } return `${r} ${log.join()}` }
export function switchNaN(n: number): string { switch (n) { case NaN: return "nan"; case 0: return "zero"; case -1: return "minus" } return "none" }
export function switchTrue(n: number): string { switch (true) { case n > 10: return "big"; case n > 5: return "mid"; default: return "small" } }
export function switchInLoop(xs: readonly number[]): string { let t = ""; for (const x of xs) { switch (x) { case 0: continue; case 1: break; default: t += "d" } t += x } return t }
export function finallyWins(n: number): number { try { if (n > 0) return 1; throw new Error("x") } catch { return 2 } finally { if (n > 5) return 3 } }
export function finallyAfterValue(): string { let x = 1; const f = (): number => { try { return x } finally { x = 2 } }; return `${f()} ${x}` }
export function finallyAfterList(): string { const f = (): number[] => { const xs = [1]; try { return xs } finally { xs.push(2) } }; return f().join() }
export function finallyBreaks(): string { const out: number[] = []; for (let i = 0; i < 3; i++) { try { if (i === 1) throw new Error("x"); out.push(i) } catch { out.push(-1); continue } finally { out.push(9); if (i === 1) break } } return out.join() }
export function finallyDropsThrow(): string { for (const x of [1, 2]) { try { throw new Error(String(x)) } finally { continue } } return "done" }
export function nestedFinally(): string { const log: string[] = []; try { try { throw new Error("a") } finally { log.push("f1"); try { throw new Error("b") } catch (e) { log.push((e as Error).message) } } } catch (e) { log.push((e as Error).message) } return log.join() }
export function throwInCatch(): string { const log: string[] = []; try { try { throw new Error("a") } catch { throw new Error("c") } finally { log.push("f") } } catch (e) { log.push(e instanceof Error ? e.message : "?") } return log.join() }
export function loopValue(n: number): number { let r = 0; do { r++; if (r === 2) continue; n-- } while (n > 0 && r < 20); return r }
export function shadowed(x: number): string { const y = x; { const x = y + 1; { const y = x * 2; return `${x} ${y}` } } }
export function shadowInCatch(): string { const e = "out"; try { throw new Error("in") } catch (e) { void e } return e }
export function functionsHoisted(): number { return later(2); function later(n: number): number { return n * helper() } function helper(): number { return 21 } }
export function recursionOfConst(n: number): number { const f = (k: number): number => (k <= 1 ? 1 : k * f(k - 1)); return f(Math.min(Math.abs(Math.trunc(n)) || 0, 20)) }
export function paramChanged(n: number): string { const f = (a: number, g = (): number => a): string => { a = a + 1; return `${a} ${g()}` }; return f(n) }
export function forLetCopy(): string { const out: number[] = []; for (let i = 0; i < 5; i++) { const g = (): void => { i += 1 }; g(); out.push(i) } return out.join() }
export function emptyBodies(n: number): number { let i = n; for (; i < 10 && i > -10; i++); return i }
