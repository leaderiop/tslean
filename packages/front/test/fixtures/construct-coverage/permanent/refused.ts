interface P { readonly a: number }
// CallExpression: refused TSL-E209
export function evals(): string { eval("1"); return "a" }
// NewExpression: refused TSL-E310
export function newProxy(p: P): number { return new Proxy(p, {}).a }
// NewExpression: refused TSL-E205
export function newWeakRef(p: P): number { return new WeakRef(p).deref()?.a ?? 0 }
// ImportKeyword: refused TSL-E100
export async function importCall(s: string): Promise<number> { await import(s); return 1 }
// FunctionDeclaration: modelled
export function beside(n: number): number { return n + 1 }
