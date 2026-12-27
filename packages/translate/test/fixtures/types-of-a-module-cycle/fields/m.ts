import { helper, valueOf, type Ha } from "./use.ts"
export interface M { readonly n: number; readonly next: M | undefined }
export const a = (n: number): number => helper(n)
export const f = (h: Ha): number => h.m.n + h.w
export const all = (n: number): number => f({ m: { n, next: { n, next: undefined } }, w: valueOf({ n: a(n), next: undefined }) })
