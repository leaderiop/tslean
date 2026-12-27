import type { Nums } from "./barrel.ts"
import type { Box } from "./c.ts"
export const inc = (n: number): number => n + 1
export const sum = (t: Nums): number => t.kids.reduce((s, k) => s + sum(k), t.v)
export interface OnlyField { readonly box: Box }
export const boxed = (o: OnlyField): number => sum(o.box.tree)
