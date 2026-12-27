import { inc, sum, boxed } from "./a.ts"
import type { Nums } from "./b.ts"
export interface Box { readonly tree: Nums; readonly size: number }
export const wrap = (tree: Nums): Box => ({ tree, size: inc(sum(tree)) })
export const run = (n: number): number => { const t: Nums = { v: n, kids: [{ v: 1, kids: [] }] }; const b = wrap(t); return b.size + boxed({ box: b }) }
