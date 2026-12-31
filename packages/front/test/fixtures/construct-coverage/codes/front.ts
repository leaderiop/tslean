// code: refused TSL-E111
export function e111(f: <T>(x: T) => T): number { return f(1) }
// code: refused TSL-E117
export function e117(x: "a" | "b" | { readonly _tag: "c"; readonly a: number } | { readonly _tag: "d" }): number { return 1 }
// code: refused TSL-E201
export function e201(o: { readonly a: number }, k: string): boolean { return k in o }
// code: refused TSL-E216
export function e216(a: { readonly k: number }, b: { readonly k?: number | undefined }): number { const c = { ...a, ...b }; return c.k ?? 0 }
// code: refused TSL-E251
export const e251 = (n: number): number => { const g = function* (): Generator<number> { return 1 }; return n }
// code: refused TSL-E304
export function e304(xs: readonly { readonly a: number }[], x: { readonly a: number }): boolean { return xs.includes(x) }
// code: refused TSL-E231
export let shared = 0
// code: refused TSL-E215
export function share(): void { shared = 1 }
export async function awaited(n: number): Promise<number> { return n }
// code: refused TSL-E308
export async function e308(n: number): Promise<number> { const a = shared; await awaited(n); return a + shared }
