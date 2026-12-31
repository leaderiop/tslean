interface Box { readonly a: number }
// code: refused TSL-E500
export function e500(t: readonly [number, number]): number { return t.map((x) => x + 1).length }
export function whiles(n: number): number { let i = 0; while (i < n) i += 1; return i }
// code: refused TSL-E500
function keyBehind<T>(t: T, a: number): { readonly a?: number } { return { ...(t && { a }) } }
  export const requiredKey = (s: string): { readonly a?: number } => keyBehind<string>(s, 1)
// code: refused TSL-E502
export const e502 = whiles(3)
// code: refused TSL-E504
export function e504(n: number): number { try { return whiles(n) } finally { return 0 } }
// code: refused TSL-E506
export function e506(k: "a" | "b", n: number): number { let r = 0; switch (k) { case "a": try { if (n > 1) break; r = 1 } catch { r = 2 } r += 1; break; default: r = 3 } return r }
// code: refused TSL-E507
export function e507(n: number): number { return e504(n) }
// code: refused TSL-E508
export function e508(n: number): number { let b: Box; if (n > 0) b = { a: 1 }; else b = { a: 2 }; return b.a }
// code: refused TSL-E509
export function e509(n: number): number { if (n > 0) throw null; return n }
type Item = { readonly a: number } | undefined | null
const one: Item = { a: 1 }
const isList = (x: unknown): boolean => Array.isArray(x)
// code: refused TSL-E512
export function e512(): boolean { return isList([undefined, null, one]) }
