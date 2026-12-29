// EmptyStatement: modelled
// ReturnStatement: modelled
export function empty(n: number): number { ; return n }
// VariableStatement: modelled
export function variable(n: number): number { const a = n; let b = a; b += 1; return b }
// VariableStatement: refused TSL-E231
export function variableVar(n: number): number { var a = n; return a }
// VariableStatement: modelled
export function pattern(p: { readonly a: number; readonly b: number }): number { const { a, b } = p; return a - b }
// VariableStatement: refused TSL-E245
export function using(n: number): number { using a = null; return a === null ? n : 0 }
// ExpressionStatement: modelled
export function expression(n: number): number { let a = 0; a = n; return a }
// IfStatement: modelled
export function ifElse(n: number): number { if (n > 1) { return 1 } else { return 0 } }
// DoStatement: modelled
export function doWhile(n: number): number { let i = 0; do { i += 1 } while (i < n); return i }
// WhileStatement: modelled
export function whileLoop(n: number): number { let i = 0; while (i < n) i += 1; return i }
// ForStatement: modelled
export function forLoop(n: number): number { let s = 0; for (let i = 0; i < n; i++) s += i; return s }
// ForInStatement: refused TSL-E233
export function forIn(o: Readonly<Record<string, number>>): number { let s = 0; for (const k in o) s += k.length; return s }
// ForOfStatement: modelled
export function ofArray(xs: readonly number[]): number { let s = 0; for (const x of xs) s += x; return s }
// ForOfStatement: modelled
export function ofSet(xs: ReadonlySet<number>): number { let s = 0; for (const x of xs) s += x; return s }
// ForOfStatement: modelled
export function ofMap(xs: ReadonlyMap<string, number>): number { let s = 0; for (const e of xs) s += e[1]; return s }
// ForOfStatement: modelled
export function ofString(t: string): number { let s = 0; for (const c of t) s += c.length; return s }
// ForOfStatement: refused TSL-E230
export function ofPattern(xs: ReadonlyMap<string, number>): number { let s = 0; for (const [, v] of xs) s += v; return s }
// ForOfStatement: refused TSL-E406
export async function ofAwait(xs: readonly number[]): Promise<number> { let s = 0; for await (const x of xs) s += x; return s }
// ContinueStatement: modelled
export function continues(xs: readonly number[]): number { let s = 0; for (const x of xs) { if (x < 0) continue; s += x } return s }
// BreakStatement: modelled
export function breaks(xs: readonly number[]): number { let s = 0; for (const x of xs) { if (x < 0) break; s += x } return s }
// ReturnStatement: modelled
export function returnsNothing(n: number): void { if (n > 0) return }
// SwitchStatement: modelled
export function cases(k: "a" | "b"): number { switch (k) { case "a": return 1; case "b": return 2 } }
// SwitchStatement: modelled
export function shared(k: "a" | "b" | "c"): number { switch (k) { case "a": case "b": return 1; default: return 2 } }
// SwitchStatement: refused TSL-E235
export function fallsThrough(k: "a" | "b"): number { let n = 0; switch (k) { case "a": n = 1; case "b": n += 2 } return n }
// SwitchStatement: refused TSL-E235
export function switchTrue(n: number): number { switch (true) { case n > 1: return 1; default: return 0 } }
// SwitchStatement: refused TSL-E235
export function switchConst(n: number): number { const one = 1; switch (n) { case one: return 1; default: return 0 } }
// LabeledStatement: modelled
// ContinueStatement: modelled
export function labelled(xs: readonly number[]): number { let s = 0; outer: for (const x of xs) { for (const y of xs) { if (y > x) continue outer; s += y } } return s }
// LabeledStatement: refused TSL-E236
export function labelledBlock(n: number): number { spot: { if (n > 0) break spot; return 1 } return 0 }
// ThrowStatement: modelled
export function throws(n: number): number { if (n < 0) throw new Error("negative"); return n }
// ThrowStatement: refused TSL-E240
export function throwsTwo(n: number): number { if (n < 0) throw "a"; if (n > 9) throw 1; return n }
// TryStatement: modelled
export function tryCatch(n: number): number { try { return throws(n) } catch { return 0 } }
// TryStatement: modelled
export function tryFinally(n: number): number { let a = 0; try { a = throws(n) } finally { a += 1 } return a }
// TryStatement: refused TSL-E504
export function finallyReturns(n: number): number { try { return throws(n) } finally { return 0 } }
// DebuggerStatement: refused TSL-E230
export function debugs(n: number): number { debugger; return n }
// FunctionDeclaration: refused TSL-E232
export function inner(n: number): number { if (n > 0) { function f(): number { return 1 } return f() } return 0 }
// VariableStatement: modelled
export function block(n: number): number { { const n = 1; if (n > 2) return n } return n }
// ForOfStatement: modelled
export function ofObjects(xs: readonly { readonly a: number }[]): number { let s = 0; for (const x of xs) s += x.a; return s }
// ForOfStatement: refused TSL-E102
export function ofGenerator(xs: Iterable<number>): number { let s = 0; for (const x of xs) s += x; return s }
// SwitchStatement: modelled
export function switchDefaultOnly(n: number): number { switch (n) { default: return 1 } }
// BreakStatement: refused TSL-E506
// SwitchStatement: refused TSL-E506
export function breaksInTry(k: "a" | "b", n: number): number { let r = 0; switch (k) { case "a": try { if (n > 1) break; r = 1 } catch { r = 2 } r += 1; break; default: r = 3 } return r }
// BinaryExpression: refused TSL-E213
export function catchUses(n: number): string { try { return `${throws(n)}` } catch (e) { return e instanceof Error ? e.message : "" } }
// VariableStatement: modelled
export function letWithoutValue(n: number): number { let a: number; if (n > 0) a = 1; else a = 2; return a }
// VariableStatement: modelled
export function defaultPattern(p: { readonly a?: number }): number { const { a = 1 } = p; return a }
// VariableStatement: refused TSL-E230
export function restPattern(p: { readonly a: number; readonly b: number }): number { const { a, ...r } = p; return a + r.b }
// ExpressionStatement: refused TSL-E215
export function swaps(a: number, b: number): number { let x = a; let y = b; [x, y] = [y, x]; return x - y }
