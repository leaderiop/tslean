import { f, fs, fc, type I } from "./a.ts"
import { mk, mks, nest } from "./b.ts"
export const g = (n: number): number => f(mk(n))
export const gs = (n: number): number => fs(mks(n))
export const gc = (n: number): number => fc(nest(n))
export const gm = (n: number): number => { const m: { readonly i: I | null } = { i: mk(n) }; return m.i === null ? 0 : f(m.i) }
