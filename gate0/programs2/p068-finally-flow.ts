// finally, with what the model accepts
export function ret(n: number): string { let s = "a"; try { if (n > 0) return s; s += "b" } finally { s += "f" } return s }
export function thrown(n: number): string { let s = ""; try { s += "t"; if (n > 0) throw new Error("x"); s += "u" } catch { s += "c" } finally { s += "f" } return s }
export function inner(n: number): string { let s = ""; try { try { if (n > 0) throw new Error("x"); s += "1" } finally { s += "2" } } catch { s += "3" } return s }
export function inLoop(xs: readonly number[]): string { let s = ""; for (const x of xs) { try { if (x === 0) continue; if (x < 0) break; s += `${x}` } finally { s += "f" } } return s }
export function list(n: number): readonly number[] { const a = [0]; try { a.push(1); if (n > 0) throw new Error("x"); a.push(2) } catch { a.push(3) } return a }
export function catchThrow(n: number): string { let s = ""; try { try { throw new Error("a") } catch { s += "c"; if (n > 0) throw new Error("b"); s += "d" } finally { s += "f" } } catch { s += "o" } return s }
export function msg(n: number): string { try { if (n === 1) throw new Error("one"); if (n === 2) throw new Error(""); return "ok" } catch (e) { return e instanceof Error ? `m:${e.message}` : "?" } }
export function cond(n: number): number { let k = 0; while (k < 10) { try { k += 1; if (k === n) return k * 100 } finally { k += 1 } } return k }
function raise(n: number): number { if (n < 0) throw new Error("neg"); return n }
export function order(a: number, b: number): string { let s = ""; try { const x = raise(a); s += "x"; const y = raise(b); s += `${x + y}` } catch { s += "!" } return s }
export function inExpr(a: number): string { let s = "k"; try { s = `${s}${raise(a)}` } catch { s += "e" } return s }
export function some(xs: readonly number[]): string { try { return String(xs.some((x) => raise(x) > 5)) } catch { return "threw" } }
