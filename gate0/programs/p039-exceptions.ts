// finally, rethrow, messages
export function fin(): string { const log: string[] = []; const f = (): number => { let x = 1; try { return x } finally { x = 2; log.push("f") } }; return `${f()} ${log.join()}` }
export function finMut(): string { const f = (): number[] => { const a = [1]; try { return a } finally { a.push(2) } }; return f().join() }
export function catchFin(b: boolean): string { let s = ""; try { s += "t"; if (b) throw new Error("x"); s += "u" } catch (e) { s += e instanceof Error ? e.message : "?" } finally { s += "f" } return s }
export function partial(): string { const a: number[] = []; const g = (n: number): void => { a.push(n); if (n > 1) throw new Error("big"); a.push(-n) }; try { g(1); g(2); g(3) } catch { a.push(0) } return a.join() }
export function nested(): string { let s = ""; try { try { throw new Error("in") } finally { s += "1" } } catch (e) { s += e instanceof Error ? e.message : "" } return s }
export function rethrow(): string { const f = (): never => { try { throw new TypeError("a") } catch (e) { throw e } }; try { return f() } catch (e) { return `${e instanceof TypeError} ${e instanceof RangeError} ${e instanceof Error}` } }
export function loopTry(xs: readonly number[]): string { const out: string[] = []; for (const x of xs) { try { if (x === 0) continue; if (x < 0) break; if (x > 9) throw new Error("e"); out.push(`${x}`) } catch { out.push("c") } finally { out.push("f") } } return out.join("") }
export function notFn(o: { readonly a: readonly { readonly b: number }[] }): string { try { return String(o.a[0]!.b) } catch (e) { return e instanceof TypeError ? "te" : "other" } }
export function runNotFn(): string { return notFn({ a: [] }) + notFn({ a: [{ b: 1 }] }) }
class Bad extends Error { readonly code: number; constructor(code: number) { super(`code ${code}`); this.name = "Bad"; this.code = code } }
export function custom(n: number): string { try { if (n > 0) throw new Bad(n); return "ok" } catch (e) { return e instanceof Bad ? `${e.name} ${e.message} ${e.code} ${e instanceof Error}` : "no" } }
export function text(): string { return `${new Error("m")}` + String(new TypeError("t")) + String(new Bad(1)) }
export function keysErr(): string { return Object.keys(new Bad(3)).join() + JSON.stringify(new Bad(3)) }
export function cause(): string { const e = new Error("a", { cause: "b" }); return String(e.cause) }
export function assign(): number { let x = 0; try { x = (() => { throw new Error("n") })() } catch { return x } return 1 }
export function inCb(xs: readonly number[]): string { let n = 0; try { xs.forEach((x) => { if (x < 0) throw new Error("neg"); n += x }) } catch { return `e${n}` } return `${n}` }
