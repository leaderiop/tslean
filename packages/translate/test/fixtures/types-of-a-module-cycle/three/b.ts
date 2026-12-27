import { type Box, wrap } from "./c.ts"
export interface Tree<T> { readonly v: T; readonly kids: readonly Tree<T>[] }
export type Nums = Tree<number>
export const dbl = (n: number): number => n * 2
export const viaC = (n: number): number => { const t: Nums = { v: n, kids: [{ v: 1, kids: [] }] }; return wrap(t).tree.v }
export const open = (b: Box): number => b.tree.kids.length
