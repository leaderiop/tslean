import type { C } from "./b.ts"
export interface I { readonly n: number; readonly c: C | null }
export const f = (i: I): number => i.c === null ? i.n : 1 + i.c.n
export const fs = (is: readonly I[]): number => is.reduce((s, i) => s + f(i), 0)
export const fc = (c: C): number => c.i === null ? c.n : f(c.i)
